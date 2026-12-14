import { Box3, Vector3 } from 'three'
import { z } from 'zod'

export const primitives = ['Box', 'Sphere', 'Cylinder', 'Cone', 'Pyramid', 'Wedge', 'Torus'] as const
export type Primitive = (typeof primitives)[number]
export const axes = ['X', 'Y', 'Z'] as const
export type Axis = 0 | 1 | 2
export const dimensions: Axis[] = [0, 1, 2]
const point = z.tuple([z.number(), z.number(), z.number()])
export type Point = z.infer<typeof point>
const color = z.string().regex(/^#[a-f\d]{6}$/i)
const part = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    kind: z.enum([...primitives, 'Mesh']),
    vertices: z.array(point).min(3),
    faces: z.array(z.array(z.int().nonnegative()).min(3)).min(1),
    color,
    paint: z.record(z.string(), color),
    hidden: z.boolean(),
    negative: z.boolean().optional(),
    group: z.string().optional(),
  })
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
  return {
    ...p,
    vertices: p.vertices.map((pt, i) =>
      vertex === undefined || i === vertex ? fn(vec(pt)).toArray() : pt,
    ),
  }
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
