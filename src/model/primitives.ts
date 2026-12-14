import { Vector3 } from 'three'
import { makePart, transform, vec, type Part, type Point, type Primitive } from './mesh'

const tau = Math.PI * 2
export const palette = [
  '#f4efe1',
  '#bfc8d4',
  '#657286',
  '#30394b',
  '#212129',
  '#a66c50',
  '#eb5144',
  '#f18739',
  '#f7bd45',
  '#7cb869',
  '#36a793',
  '#4baada',
  '#4275d7',
  '#655ac9',
  '#ac69cb',
  '#da5888',
  '#f2a4a3',
  '#ffffff',
]

// Radii and heights trace the outside profile, from the bottom to the top.
export function lathe(
  profile: [number, number][],
  segments: number,
  color: string,
  kind: Part['kind'] = 'Cylinder',
  closed = false,
) {
  const vertices: Point[] = [],
    faces: number[][] = []
  const rings = profile.map(([r, z]) =>
    Array.from(
      { length: r === 0 ? 1 : segments },
      (_, i) =>
        vertices.push([r * Math.cos((tau * i) / segments), r * Math.sin((tau * i) / segments), z]) - 1,
    ),
  )
  const bottom = rings[0],
    top = rings[rings.length - 1]
  if (closed) rings.push(bottom)
  else {
    if (bottom.length > 1) faces.push([...bottom].reverse())
    if (top.length > 1) faces.push(top)
  }
  for (let j = 1; j < rings.length; j++) {
    const a = rings[j - 1],
      b = rings[j]
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments
      faces.push([
        ...new Set([a[i % a.length], a[next % a.length], b[next % b.length], b[i % b.length]]),
      ])
    }
  }
  return makePart(kind, vertices, faces, color)
}
export function prism(
  points: [number, number][],
  height: number,
  color: string,
  kind: Part['kind'] = 'Mesh',
) {
  const n = points.length
  const vertices = [0, height].flatMap((z) => points.map(([x, y]): Point => [x, y, z]))
  const base = points.map((_, i) => i)
  return makePart(
    kind,
    vertices,
    [
      [...base].reverse(),
      base.map((i) => i + n),
      ...base.map((i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n]),
    ],
    color,
  )
}
function unit(kind: Primitive, c: string) {
  switch (kind) {
    case 'Box':
      return prism(
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ],
        2,
        c,
        kind,
      )
    case 'Wedge':
      return transform(
        prism(
          [
            [-1, 0],
            [1, 0],
            [-1, 2],
          ],
          2,
          c,
          kind,
        ),
        (v) => v.set(v.x, 1 - v.z, v.y),
      )
    case 'Pyramid':
      return transform(
        lathe(
          [
            [Math.SQRT2, 0],
            [0, 2],
          ],
          4,
          c,
          kind,
        ),
        (v) => v.applyAxisAngle(new Vector3(0, 0, 1), Math.PI / 4),
      )
    case 'Cone':
      return lathe(
        [
          [1, 0],
          [0, 2],
        ],
        32,
        c,
        kind,
      )
    case 'Cylinder':
      return lathe(
        [
          [1, 0],
          [1, 2],
        ],
        32,
        c,
        kind,
      )
    case 'Sphere':
      return lathe(
        Array.from({ length: 17 }, (_, i) => [
          i === 16 ? 0 : Math.sin((i * Math.PI) / 16),
          1 - Math.cos((i * Math.PI) / 16),
        ]),
        32,
        c,
        kind,
      )
    case 'Torus':
      return lathe(
        Array.from({ length: 16 }, (_, i) => [
          0.72 + 0.28 * Math.cos((tau * i) / 16),
          1 + Math.sin((tau * i) / 16),
        ]),
        32,
        c,
        kind,
        true,
      )
  }
}
export function primitive(kind: Primitive, center: Point, size: Point, color: string, anchor?: Point) {
  const part = unit(kind, color)
  const origin = vec(center),
    scale = vec(size).multiplyScalar(0.5),
    pivot = new Vector3(0, 0, 1)
  if (anchor) {
    // Pick a real corner, rim point or pole before scaling, so resizing won't change the contact.
    const corner = vec(anchor).sub(origin).divide(scale).add(pivot)
    const z = corner.z < 1 ? 0 : 2
    const end = part.vertices.filter((p) => p[2] === z)
    const distance = (p: Point) => vec(p).distanceToSquared(corner)
    pivot.fromArray(end.reduce((best, p) => (distance(p) < distance(best) ? p : best)))
    origin.fromArray(anchor)
  }
  return transform(part, (v) => v.sub(pivot).multiply(scale).add(origin))
}
