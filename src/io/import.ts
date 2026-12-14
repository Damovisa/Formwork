import {
  Color,
  Group,
  InstancedMesh,
  LoadingManager,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { strFromU8, unzipSync } from 'fflate'
import { id, makePart, type Part, type Point } from '../model/mesh'
import { parseProject } from './files'

function projectParts(text: string) {
  const groups = new Map<string, string>()
  return parseProject(text).parts.map((part) => {
    if (part.group) {
      if (!groups.has(part.group)) groups.set(part.group, id())
      part.group = groups.get(part.group)
    }
    part.id = id()
    return part
  })
}

function objBundle(data: ArrayBuffer) {
  let total = 0
  const files = unzipSync(new Uint8Array(data), {
    filter: ({ name, originalSize }) => {
      if (!/\.(obj|mtl)$/i.test(name)) return false
      total += originalSize
      if (total > 64 * 1024 * 1024) throw new Error('The uncompressed model exceeds 64 MB.')
      return true
    },
  })
  const objects = Object.keys(files).filter((name) => /\.obj$/i.test(name))
  if (objects.length !== 1) throw new Error('Choose a ZIP containing one OBJ file.')
  const scene = new OBJLoader().parse(strFromU8(files[objects[0]]))
  const colors = new Map<string, Color>()
  for (const [name, bytes] of Object.entries(files)) {
    if (!/\.mtl$/i.test(name)) continue
    // Read diffuse colors only. Never load texture paths from a material library.
    const { materialsInfo } = new MTLLoader().parse(strFromU8(bytes), '')
    for (const [key, { kd }] of Object.entries(materialsInfo)) {
      if (kd) colors.set(key, new Color().setRGB(kd[0], kd[1], kd[2], SRGBColorSpace))
    }
  }
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const material of materials) {
      const color = colors.get(material.name)
      if (color) material.color.copy(color)
    }
  })
  return scene
}

function stlMesh(data: ArrayBuffer) {
  // Check the declared triangle count before the loader allocates its buffers.
  if (data.byteLength < 84) throw new Error('Incomplete STL file.')
  const binary = 84 + new DataView(data).getUint32(80, true) * 50 === data.byteLength
  const input = binary ? data : strFromU8(new Uint8Array(data)).trimStart()
  if (typeof input === 'string' && !input.startsWith('solid')) throw new Error('Invalid STL file.')
  const geometry = new STLLoader().parse(input)
  const color = geometry.hasAttribute('color') ? '#ffffff' : '#629ada'
  return new Mesh(geometry, new MeshStandardMaterial({ color }))
}

async function loadScene(file: File): Promise<Object3D> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'obj') return new OBJLoader().parse(await file.text())
  if (extension === 'zip') return objBundle(await file.arrayBuffer())
  if (extension === 'stl') return stlMesh(await file.arrayBuffer())
  if (extension === 'glb') {
    const manager = new LoadingManager().setURLModifier((url) => {
      if (/^(blob:|data:)/i.test(url)) return url
      throw new Error('Choose a GLB with embedded data.')
    })
    const { scene } = await new GLTFLoader(manager).parseAsync(await file.arrayBuffer(), '')
    const root = new Group()
    root.rotation.x = Math.PI / 2
    root.scale.setScalar(1000)
    return root.add(scene)
  }
  throw new Error('Choose an STL, OBJ, OBJ ZIP, GLB or Formwork project.')
}

function meshPart(mesh: Mesh, world: Matrix4, name: string) {
  const { geometry, material } = mesh
  const position = geometry.getAttribute('position')
  const colors = geometry.getAttribute('color')
  const count = geometry.index?.count ?? position?.count
  if (!position || !count || count % 3) throw new Error('Incomplete triangle data.')
  const vertices: Point[] = [],
    faces: number[][] = []
  const part = makePart('Mesh', vertices, faces, '#629ada', mesh.name || name)
  const reversed = world.determinant() < 0
  const indices = new Map<string, number>()
  const point = new Vector3()
  const color = new Color(),
    tint = new Color()
  let group = 0
  for (let i = 0; i < count; i += 3) {
    const face = []
    color.setRGB(0, 0, 0)
    for (let j = i; j < i + 3; j++) {
      const index = geometry.index ? geometry.index.getX(j) : j
      mesh.getVertexPosition(index, point).applyMatrix4(world)
      const xyz = point.toArray()
      if (!xyz.every(Number.isFinite)) throw new Error('Invalid vertex coordinates.')
      // STL and split normals repeat positions. Weld them so vertex edits move every adjacent face.
      const key = xyz.join(',')
      let shared = indices.get(key)
      if (shared === undefined) {
        shared = vertices.push(xyz) - 1
        indices.set(key, shared)
      }
      face.push(shared)
      if (colors) color.add(tint.fromBufferAttribute(colors, index))
    }
    if (face[0] === face[1] || face[1] === face[2] || face[2] === face[0]) continue
    while (geometry.groups[group + 1]?.start <= i) group++
    const mat = Array.isArray(material) ? material[geometry.groups[group]?.materialIndex ?? 0] : material
    if (colors) color.multiplyScalar(1 / 3)
    else color.set(0xffffff)
    if ('color' in mat && mat.color instanceof Color) color.multiply(mat.color)
    if (!color.toArray().every(Number.isFinite)) throw new Error('Invalid face color.')
    const hex = '#' + color.getHexString()
    if (!faces.length) part.color = hex
    else if (hex !== part.color) part.paint[faces.length] = hex
    faces.push(reversed ? face.reverse() : face)
  }
  if (!faces.length) throw new Error('No usable triangles in the mesh.')
  return part
}

export async function importModel(file: File): Promise<Part[]> {
  if (/\.json$/i.test(file.name)) {
    const parts = projectParts(await file.text())
    if (!parts.length) throw new Error('This project is empty.')
    return parts
  }
  const scene = await loadScene(file)
  const parts: Part[] = []
  const name = file.name.replace(/\.[^.]+$/, '')
  scene.updateMatrixWorld(true)
  scene.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return
    if (object instanceof InstancedMesh) {
      const matrix = new Matrix4()
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, matrix)
        parts.push(meshPart(object, matrix.premultiply(object.matrixWorld), name))
      }
    } else parts.push(meshPart(object, object.matrixWorld, name))
  })
  if (!parts.length) throw new Error('No mesh faces found in this file.')
  return parts
}
