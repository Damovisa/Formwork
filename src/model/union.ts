import type { Manifold, ManifoldToplevel } from 'manifold-3d'
import { faceColor, makePart, triangles, type Part, type Point } from './mesh'

export function union(kernel: ManifoldToplevel, parts: Part[]) {
  const owned: Manifold[] = []
  const colors: string[] = []
  try {
    const inputs = parts.map((part) => {
      const tris = triangles(part)
      const offset = colors.length
      part.faces.forEach((_, i) => colors.push(faceColor(part, i)))
      const solid = new kernel.Manifold(
        new kernel.Mesh({
          numProp: 3,
          vertProperties: new Float32Array(part.vertices.flat()),
          triVerts: new Uint32Array(tris.flatMap((t) => t.indices)),
          faceID: new Uint32Array(tris.map((t) => offset + t.face)),
          runIndex: new Uint32Array([0, tris.length * 3]),
          runOriginalID: new Uint32Array([kernel.Manifold.reserveIDs(1)]),
        }),
      )
      owned.push(solid)
      return solid
    })
    const result = kernel.Manifold.union(inputs)
    owned.push(result)
    if (result.status() !== 'NoError' || result.isEmpty())
      throw new Error('Union failed. Check that each part is a closed solid.')
    const mesh = result.getMesh(),
      vertices: Point[] = [],
      faces: number[][] = []
    for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp)
      vertices.push([mesh.vertProperties[i], mesh.vertProperties[i + 1], mesh.vertProperties[i + 2]])
    for (let i = 0; i < mesh.triVerts.length; i += 3)
      faces.push(Array.from(mesh.triVerts.subarray(i, i + 3)))
    const merged = makePart('Mesh', vertices, faces, parts[0].color, 'Union')
    mesh.faceID.forEach((index, i) => {
      if (colors[index] && colors[index] !== merged.color) merged.paint[i] = colors[index]
    })
    return merged
  } finally {
    owned.reverse().forEach((s) => s.delete())
  }
}
