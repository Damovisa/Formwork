import { Box3, ExtrudeGeometry, Path, Shape, Triangle, Vector2, Vector3 } from 'three'
import { Font, type FontData } from 'three/addons/loaders/FontLoader.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import bitter from './fonts/bitter_regular.typeface.json'
import bitterBold from './fonts/bitter_bold.typeface.json'
import bodoniModa from './fonts/bodoni-moda_regular.typeface.json'
import bodoniModaBold from './fonts/bodoni-moda_bold.typeface.json'
import caveat from './fonts/caveat_regular.typeface.json'
import caveatBold from './fonts/caveat_bold.typeface.json'
import chakraPetch from './fonts/chakra-petch_regular.typeface.json'
import chakraPetchBold from './fonts/chakra-petch_bold.typeface.json'
import gentilis from './fonts/gentilis_regular.typeface.json'
import gentilisBold from './fonts/gentilis_bold.typeface.json'
import helvetiker from './fonts/helvetiker_regular.typeface.json'
import helvetikerBold from './fonts/helvetiker_bold.typeface.json'
import nunito from './fonts/nunito_regular.typeface.json'
import nunitoBold from './fonts/nunito_bold.typeface.json'
import optimer from './fonts/optimer_regular.typeface.json'
import optimerBold from './fonts/optimer_bold.typeface.json'
import oswald from './fonts/oswald_regular.typeface.json'
import oswaldBold from './fonts/oswald_bold.typeface.json'
import spaceMono from './fonts/space-mono_regular.typeface.json'
import spaceMonoBold from './fonts/space-mono_bold.typeface.json'
import { makePart, round, vec, type Part, type Point, type TextShape } from './mesh'

function family(regular: FontData, bold: FontData) {
  return { regular: new Font(regular), bold: new Font(bold) }
}

export const fonts = {
  Bitter: family(bitter, bitterBold),
  'Bodoni Moda': family(bodoniModa, bodoniModaBold),
  Caveat: family(caveat, caveatBold),
  'Chakra Petch': family(chakraPetch, chakraPetchBold),
  Gentilis: family(gentilis, gentilisBold),
  Helvetiker: family(helvetiker, helvetikerBold),
  Nunito: family(nunito, nunitoBold),
  Optimer: family(optimer, optimerBold),
  Oswald: family(oswald, oswaldBold),
  'Space Mono': family(spaceMono, spaceMonoBold),
} satisfies Record<TextShape['font'], ReturnType<typeof family>>

// Measure the actual face along the reading direction and the top of the
// letters. Rotating an old bounding box would grow it on every turn.
function frame(points: Point[], right: Vector3, up: Vector3) {
  const origin = vec(points[0])
  const box = new Box3()
  for (const point of points) {
    const v = vec(point).sub(origin)
    box.expandByPoint(new Vector3(v.dot(right), v.dot(up), 0))
  }
  const { x, y } = box.getCenter(new Vector3())
  const { x: width, y: height } = box.getSize(new Vector3())
  if (!width || !height) throw new Error('Choose a flat face with room for text.')
  return {
    surfacePoints: points,
    center: origin.addScaledVector(right, x).addScaledVector(up, y).toArray(),
    right: right.toArray(),
    up: up.toArray(),
    width,
    height,
  }
}

// Follow the connected flat patch, not just the triangle hit by the ray or
// every coplanar face in a mesh with several separate shells.
function surface(part: Part, face: number) {
  const [first, second, third] = part.faces[face]
  const origin = vec(part.vertices[first])
  const normal = Triangle.getNormal(origin, vec(part.vertices[second]), vec(part.vertices[third]), new Vector3())
  if (!normal.lengthSq()) throw new Error('Choose a face with room for text.')
  const neighbors = new Map<number, number[][]>()
  const flat = part.vertices.map((p) => Math.abs(vec(p).sub(origin).dot(normal)) < 1e-5)
  if (!part.faces[face].every((i) => flat[i])) throw new Error('Choose a flat face for text.')
  for (const polygon of part.faces) {
    if (!polygon.every((i) => flat[i])) continue
    for (const i of polygon) {
      if (!neighbors.has(i)) neighbors.set(i, [])
      neighbors.get(i)!.push(polygon)
    }
  }
  const indices = new Set(part.faces[face])
  for (const i of indices)
    for (const polygon of neighbors.get(i) ?? [])
      for (const j of polygon) indices.add(j)

  const right = new Vector3(0, 0, 1).cross(normal)
  if (right.lengthSq() < 1e-10) right.set(1, 0, 0).projectOnPlane(normal)
  right.normalize()
  // On a rotated rectangle, align to the actual edges rather than the
  // corners of its world bounding box. The longest vector is the diagonal.
  if (indices.size === 4) {
    const [a, b] = [...indices]
      .slice(1)
      .map((i) => vec(part.vertices[i]).sub(origin))
      .sort((a, b) => a.lengthSq() - b.lengthSq())
    if (Math.abs(a.normalize().dot(b.normalize())) < 1e-6) {
      const edge = Math.abs(a.dot(right)) >= Math.abs(b.dot(right)) ? a : b
      right.copy(edge.dot(right) < 0 ? edge.negate() : edge)
    }
  }
  return {
    ...frame(Array.from(indices, (i) => part.vertices[i]), right, normal.clone().cross(right)),
    host: part.text ? undefined : part.id,
    normal: normal.toArray(),
  }
}

export function placeText(part: Part, face: number, negative = false) {
  const frame = surface(part, face)
  const fontSize = Math.max(0.001, round(Math.min(10, frame.width / 3.5, frame.height * 0.6)))
  return renderText(
    { ...makePart('Text', [], [], '#30394b'), negative },
    {
      ...frame,
      value: 'Text',
      font: 'Helvetiker',
      bold: false,
      italic: false,
      rotation: 0,
      fontSize,
      thickness: Math.max(0.001, round(Math.min(2, fontSize / 4))),
      horizontal: 'Center',
      vertical: 'Center',
      offsetX: 0,
      offsetY: 0,
      stretch: 1,
    },
  )
}

export function rotateText(part: Part, degrees: number) {
  const text = part.text
  if (!text || !degrees) return part
  const right = vec(text.right), up = vec(text.up)
  // Projects made before text rotation stored only the face extents.
  const points = text.surfacePoints ?? [-0.5, 0.5].flatMap((x) =>
    [-0.5, 0.5].map((y) =>
      vec(text.center).addScaledVector(right, x * text.width).addScaledVector(up, y * text.height).toArray(),
    ),
  )
  const axis = new Vector3().crossVectors(right, up).normalize()
  right.applyAxisAngle(axis, (degrees % 360) * Math.PI / 180)
  return renderText(part, {
    ...text,
    ...frame(points, right, axis.cross(right)),
    rotation: ((text.rotation ?? 0) + degrees) % 360,
  })
}

// Triangulate off-axis so horizontal hole edges (e.g. #) don't fall on the
// same scan line as the outer contour. Drop tiny reversals in outline strokes.
const tilt = Math.PI / 17
const zero = new Vector2()
function contour(points: Vector2[]) {
  const result: Vector2[] = []
  for (const point of points) {
    const p = point.rotateAround(zero, tilt)
    if (!result.length || p.distanceTo(result[result.length - 1]) > 0.0051) result.push(p)
  }
  if (result.length < 3) throw new Error('The font contains a contour too small to extrude.')
  return result
}

function extrude(value: string, font: Font, italic: boolean) {
  if (!value.trim()) throw new Error('Enter some text.')
  for (const c of value) {
    if ((c === 'ÿ' && font.data.familyName === 'Helvetiker') || (c !== ' ' && !font.data.glyphs[c]?.o))
      throw new Error(`${font.data.familyName} does not support “${c}”.`)
  }
  const shapes = font.generateShapes(value, 1).map((glyph) => {
    const { shape, holes } = glyph.extractPoints(5)
    const outline = new Shape(contour(shape))
    outline.holes = holes.map((hole) => new Path(contour(hole)))
    return outline
  })
  // Weld cap and wall positions before scaling. UVs and split normals would
  // otherwise turn one solid letter into disconnected triangles.
  const raw = new ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false })
  raw.deleteAttribute('normal')
  raw.deleteAttribute('uv')
  const geometry = mergeVertices(raw, 1e-6).rotateZ(-tilt)
  const position = geometry.getAttribute('position')
  if (italic) {
    const slant = Math.tan(12 * Math.PI / 180)
    for (let i = 0; i < position.count; i++)
      position.setX(i, position.getX(i) + position.getY(i) * slant)
  }
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const center = box.getCenter(new Vector3())
  const size = box.getSize(new Vector3())
  const indices = geometry.index!.array
  const faces: number[][] = []
  for (let i = 0; i < indices.length; i += 3)
    faces.push([indices[i], indices[i + 1], indices[i + 2]])
  return { value, font, italic, position, center, size, faces }
}

// Dragging a rotation handle only changes placement, not the letter outlines.
let last: ReturnType<typeof extrude> | undefined
export function renderText(part: Part, text: TextShape): Part {
  const { value, fontSize, thickness, horizontal, vertical, offsetX, offsetY } = text
  if (!(fontSize > 0 && thickness > 0)) throw new Error('Font size and thickness must be positive.')
  const font = fonts[text.font ?? 'Helvetiker'][text.bold ? 'bold' : 'regular']
  if (!last || last.value !== value || last.font !== font || last.italic !== text.italic)
    last = extrude(value, font, text.italic)
  const { position, center, size, faces } = last
  const scaleX = fontSize * text.stretch
  const gapX = (text.width - size.x * scaleX) / 2
  const gapY = (text.height - size.y * fontSize) / 2
  const x = horizontal === 'Center' ? offsetX : horizontal === 'Left' ? offsetX - gapX : gapX - offsetX
  const y = vertical === 'Center' ? offsetY : vertical === 'Bottom' ? offsetY - gapY : gapY - offsetY
  const right = vec(text.right),
    up = vec(text.up),
    normal = vec(text.normal)
  const base = vec(text.center).addScaledVector(right, x).addScaledVector(up, y)
  if (part.negative) base.addScaledVector(normal, -thickness)
  const vertices: Point[] = []
  for (let i = 0; i < position.count; i++) {
    vertices.push(
      base
        .clone()
        .addScaledVector(right, (position.getX(i) - center.x) * scaleX)
        .addScaledVector(up, (position.getY(i) - center.y) * fontSize)
        .addScaledVector(normal, position.getZ(i) * thickness)
        .toArray(),
    )
  }
  const name = part.name === (part.text?.value ?? 'Text') ? value : part.name
  const sameFaces = part.text?.value === value && part.text.font === text.font && part.text.bold === text.bold
  return { ...part, name, text, vertices, faces, paint: sameFaces ? part.paint : {} }
}
