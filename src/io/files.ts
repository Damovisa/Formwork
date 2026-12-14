import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { strToU8, zipSync } from 'fflate'
import { faceColor, projectSchema, triangles, type Part, type Project } from '../model/mesh'
import { geometry } from '../model/geometry'
import { cutParts } from '../model/union'
import { loadKernel } from '../editor/wasm'

export const formats = {
  stl: '3D printing, millimetres, no color',
  glb: 'Games and 3D apps, with colors',
  obj: 'OBJ and color materials in a ZIP',
}
export type Format = keyof typeof formats
export function parseProject(text: string) {
  const result = projectSchema.safeParse(JSON.parse(text))
  if (!result.success) throw new Error('Not a valid Formwork project. Choose a .formwork.json file.')
  return result.data
}
export function download(name: string, data: BlobPart) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function objArchive(parts: Part[]) {
  const lines = ['# Z up, millimetres', 'mtllib model.mtl'],
    materials = new Set<string>()
  let start = 1
  for (const p of parts) {
    lines.push(`o ${p.name.replace(/\s+/g, '_')}`)
    p.vertices.forEach((point) => lines.push('v ' + point.join(' ')))
    let previous = ''
    for (const { face, indices } of triangles(p)) {
      const hex = faceColor(p, face).slice(1)
      if (hex !== previous) lines.push('usemtl c' + hex)
      materials.add(hex)
      previous = hex
      lines.push('f ' + indices.map((i) => start + i).join(' '))
    }
    start += p.vertices.length
  }
  const mtl = Array.from(materials, (hex) => {
    const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    return `newmtl c${hex}\nKd ${rgb.join(' ')}\n`
  })
  return zipSync({ 'model.obj': strToU8(lines.join('\n') + '\n'), 'model.mtl': strToU8(mtl.join('\n')) })
}
export async function exportModel(project: Project, format: Format) {
  const visible = project.parts.filter((p) => !p.hidden)
  const parts = visible.some((p) => p.negative)
    ? cutParts(await loadKernel(), visible).map((s) => s.mesh)
    : visible
  if (!parts.length) throw new Error('No visible solid remains to export.')
  if (format === 'obj') return download(project.name + '.zip', objArchive(parts).slice().buffer)
  const scene = new Group(),
    material = new MeshStandardMaterial({ vertexColors: true })
  const groups = new Map<string, Group>()
  try {
    for (const p of parts) {
      const { g } = geometry(p)
      const mesh = new Mesh(g, material)
      mesh.name = p.name
      if (p.group && !groups.has(p.group)) {
        const group = new Group()
        group.name = `Group ${groups.size + 1}`
        groups.set(p.group, group)
        scene.add(group)
      }
      const parent = p.group ? groups.get(p.group)! : scene
      if (format === 'glb') {
        g.computeBoundingBox()
        const offset = g.boundingBox!.getCenter(new Vector3())
        g.translate(-offset.x, -offset.y, -offset.z)
        mesh.position.copy(offset)
      }
      parent.add(mesh)
    }
    if (format === 'stl') {
      scene.updateMatrixWorld(true)
      const data = new STLExporter().parse(scene, { binary: true })
      download(project.name + '.stl', new Uint8Array(data.buffer).slice().buffer)
    } else {
      scene.rotation.x = -Math.PI / 2
      scene.scale.setScalar(0.001)
      const file = await new GLTFExporter().parseAsync(scene, { binary: true })
      if (!(file instanceof ArrayBuffer))
        throw new Error('The GLB encoder did not produce a binary model.')
      download(project.name + '.glb', file)
    }
  } finally {
    scene.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose()
    })
    material.dispose()
  }
}
