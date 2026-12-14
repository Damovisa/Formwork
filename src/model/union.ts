import type { Manifold, ManifoldToplevel } from 'manifold-3d'
import { bounds, faceColor, makePart, triangles, type Part, type Point } from './mesh'

export type Surface = { source: Part; mesh: Part; sourceFaces?: Uint32Array }

function combine(kernel: ManifoldToplevel, parts: Part[], operation: 'union' | 'difference') {
  const owned: Manifold[] = []
  const colors: string[] = []
  try {
    const inputs = parts.map((part) => {
      const tris = triangles(part)
      const offset = colors.length
      if (!part.negative) part.faces.forEach((_, i) => colors.push(faceColor(part, i)))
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
    const result = kernel.Manifold[operation](inputs)
    owned.push(result)
    if (result.status() !== 'NoError') throw new Error('Check that each part is a closed solid.')
    if (result.isEmpty()) return
    const mesh = result.getMesh(),
      vertices: Point[] = [],
      faces: number[][] = []
    for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp)
      vertices.push([mesh.vertProperties[i], mesh.vertProperties[i + 1], mesh.vertProperties[i + 2]])
    for (let i = 0; i < mesh.triVerts.length; i += 3)
      faces.push(Array.from(mesh.triVerts.subarray(i, i + 3)))
    const merged: Part =
      operation === 'union'
        ? makePart('Mesh', vertices, faces, parts[0].color, 'Union')
        : { ...parts[0], vertices, faces, paint: {} }
    // Cut walls have no original solid face and use the solid's base color.
    mesh.faceID.forEach((index, i) => {
      if (colors[index] && colors[index] !== merged.color) merged.paint[i] = colors[index]
    })
    return { mesh: merged, sourceFaces: mesh.faceID }
  } finally {
    owned.reverse().forEach((s) => s.delete())
  }
}

export function union(kernel: ManifoldToplevel, parts: Part[]) {
  if (parts.some((p) => p.negative)) throw new Error('Select only solids to create a union.')
  const result = combine(kernel, parts, 'union')
  if (!result) throw new Error('The union is empty.')
  return result.mesh
}

export function cutParts(kernel: ManifoldToplevel, parts: Part[]): Surface[] {
  const cutters = parts
    .filter((p) => p.negative && !p.hidden)
    .map((part) => ({ part, box: bounds([part]).box }))
  const surfaces: Surface[] = []
  for (const source of parts) {
    if (source.negative || source.hidden) continue
    const box = bounds([source]).box
    const hits = cutters.filter((c) => box.intersectsBox(c.box)).map((c) => c.part)
    if (!hits.length) {
      surfaces.push({ source, mesh: source })
      continue
    }
    const result = combine(kernel, [source, ...hits], 'difference')
    if (result) surfaces.push({ source, ...result })
  }
  return surfaces
}
