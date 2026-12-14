import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { faceColor, triangles, type Part } from './mesh'

export function geometry(part: Part) {
  const g = new BufferGeometry(),
    positions: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  for (const { indices, face } of triangles(part)) {
    const color = new Color(faceColor(part, face))
    faces.push(face)
    for (const index of indices) {
      positions.push(...part.vertices[index])
      colors.push(color.r, color.g, color.b)
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return { g, faces }
}
