import { Box3, Vector3 } from 'three'
import { z } from 'zod'

export const primitives = ['Box', 'Sphere', 'Cylinder', 'Cone', 'Pyramid', 'Wedge', 'Torus'] as const
export type Primitive = (typeof primitives)[number]
export const axes = ['X', 'Y', 'Z'] as const
export type Axis = 0 | 1 | 2
export const dimensions: Axis[] = [0, 1, 2]
const point = z.tuple([z.number(), z.number(), z.number()])
export type Point = z.infer<typeof point>
export const horizontal = ['Left', 'Center', 'Right'] as const
export const vertical = ['Top', 'Center', 'Bottom'] as const
export const typefaces = [
  'Bitter', 'Bodoni Moda', 'Caveat', 'Chakra Petch', 'Gentilis',
  'Helvetiker', 'Nunito', 'Optimer', 'Oswald', 'Space Mono',
] as const
const textShape = z.object({
  value: z.string().regex(/\S/),
  font: z.enum(typefaces).default('Helvetiker'),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  fontSize: z.number().positive(),
  thickness: z.number().positive(),
  rotation: z.number().default(0),
  surfacePoints: z.array(point).min(3).optional(),
  horizontal: z.enum(horizontal),
  vertical: z.enum(vertical),
  offsetX: z.number(),
  offsetY: z.number(),
  stretch: z.number().positive(),
  host: z.string().optional(),
  center: point,
  right: point,
  up: point,
  normal: point,
  width: z.number().positive(),
  height: z.number().positive(),
})
export type TextShape = z.infer<typeof textShape>
const color = z.string().regex(/^#[a-f\d]{6}$/i)
const part = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    kind: z.enum([...primitives, 'Mesh', 'Text']),
    text: textShape.optional(),
    vertices: z.array(point).min(3),
    faces: z.array(z.array(z.int().nonnegative()).min(3)).min(1),
    color,
    paint: z.record(z.string(), color),
    hidden: z.boolean(),
    negative: z.boolean().optional(),
    group: z.string().optional(),
  })
  .refine((p) => (p.kind === 'Text') === !!p.text, 'Invalid text shape')
  .refine(
    (p) => p.kind === 'Mesh' || (p.vertices.length >= 4 && p.faces.length >= 4),
    'Incomplete solid',
  )
  .refine((p) => p.faces.every((f) => f.every((i) => i < p.vertices.length)), 'Invalid vertex index')
export const projectSchema = z
  .object({
    version: z.literal(1),
    name: z.string().min(1),
    parts: z.array(part),
  })
  .refine((p) => new Set(p.parts.map((item) => item.id)).size === p.parts.length, 'Duplicate part ID')
export type Project = z.infer<typeof projectSchema>
export type Part = z.infer<typeof part>
export const id = () => crypto.randomUUID()
export const vec = (p: Point) => new Vector3(...p)
export function bounds(parts: Part[]) {
  const box = new Box3()
  for (const part of parts) for (const point of part.vertices) box.expandByPoint(vec(point))
  return { center: box.getCenter(new Vector3()), size: box.getSize(new Vector3()), box }
}
export const snap = (n: number, step: number) => (step ? Math.round(n / step) * step : n)
export const round = (n: number) => Number(n.toFixed(3))
export const faceColor = (part: Part, i: number) => part.paint[i] ?? part.color

// A face stays a single paint target even when the GPU needs several triangles.
export function triangles(p: Part) {
  return p.faces.flatMap(([a, ...rest], face) =>
    rest.slice(1).map((c, j) => ({ indices: [a, rest[j], c], face })),
  )
}
export function transform(p: Part, fn: (v: Vector3) => Vector3, vertex?: number): Part {
  const result: Part = {
    ...p,
    vertices: p.vertices.map((pt, i) =>
      vertex === undefined || i === vertex ? fn(vec(pt)).toArray() : pt,
    ),
  }
  if (!p.text) return result
  if (vertex !== undefined) return { ...result, kind: 'Mesh', text: undefined }

  // Carry the layout frame through the same affine edit as the mesh. Keep
  // non-uniform scaling when the user later replaces the lettering.
  const t = p.text
  const center = fn(vec(t.center))
  const direction = (axis: Point) => fn(vec(t.center).add(vec(axis))).sub(center)
  const right = direction(t.right), up = direction(t.up), normal = direction(t.normal)
  const x = right.length(), y = up.length(), z = normal.length()
  result.text = {
    ...t,
    surfacePoints: t.surfacePoints?.map((p) => fn(vec(p)).toArray()),
    center: center.toArray(),
    right: right.normalize().toArray(),
    up: up.normalize().toArray(),
    normal: normal.normalize().toArray(),
    width: t.width * x,
    height: t.height * y,
    offsetX: t.offsetX * x,
    offsetY: t.offsetY * y,
    stretch: t.stretch * x / y,
    fontSize: t.fontSize * y,
    thickness: t.thickness * z,
  }
  return result
}
export function makePart(
  kind: Part['kind'],
  vertices: Point[],
  faces: number[][],
  color: string,
  name: string = kind,
): Part {
  return { id: id(), name, kind, vertices, faces, color, paint: {}, hidden: false }
}
