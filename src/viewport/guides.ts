import { Vector2, Vector3 } from 'three'
import { axes, dimensions, triangles, vec, type Axis, type Part, type Point } from '../model/mesh'
import { chosen, pivot } from '../model/commands'
import type { Editor } from '../editor/store'
import { Camera, unit, type View } from './camera'

export function theme(name: string) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue('--cp-' + name)
    .trim()
}
const axisColors = ['danger', 'success', 'link']
function line(
  c: CanvasRenderingContext2D,
  a: Vector2,
  b: Vector2,
  width: number,
  color: string,
  opacity = 1,
) {
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.lineTo(b.x, b.y)
  c.strokeStyle = color
  c.lineWidth = width
  c.globalAlpha = opacity
  c.stroke()
  c.globalAlpha = 1
}
function dot(
  c: CanvasRenderingContext2D,
  at: Vector2,
  r: number,
  fill: string,
  border: string,
  label = '',
) {
  c.beginPath()
  c.arc(at.x, at.y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
  c.strokeStyle = border
  c.lineWidth = 1.5
  c.stroke()
  if (label) {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 12px "Segoe UI", sans-serif'
    c.fillStyle = border
    c.fillText(label, at.x, at.y + 0.6)
  }
}
export function surface(canvas: HTMLCanvasElement, w: number, h: number, dpr: number) {
  const c = canvas.getContext('2d')!
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  return c
}
export function grid(c: CanvasRenderingContext2D, cam: Camera, state: Editor['state']) {
  const { scale, width, height } = cam
  const range = Math.hypot(width, height) / scale
  const center = cam.plane(new Vector2(width / 2, height / 2))
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000].find((n) => n * scale >= 19) ?? 10000
  const ink = theme('text-muted')
  const axis = axisColors.map(theme)
  for (const normal of dimensions) {
    const primary = normal === cam.normal
    if (!primary && !state.planes) continue
    const [i, j] = dimensions.filter((k) => k !== normal)
    const extent = primary ? range : step * 12
    const root = primary ? center : new Vector3()
    function point(a: number, b: number) {
      return cam.screen(unit(i).multiplyScalar(a).addScaledVector(unit(j), b))
    }
    const x = root.getComponent(i),
      y = root.getComponent(j)
    if (!primary) {
      c.beginPath()
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const p = point(a * extent, b * extent)
        c.lineTo(p.x, p.y)
      }
      c.closePath()
      c.globalAlpha = 0.024
      c.fillStyle = axis[normal]
      c.fill()
      c.globalAlpha = 1
    }
    if (!state.grid && primary) continue
    const spacing = primary ? step : 4 * step
    for (let n = -Math.ceil(extent / spacing); n <= Math.ceil(extent / spacing); n++) {
      const a = (Math.round(x / spacing) + n) * spacing,
        b = (Math.round(y / spacing) + n) * spacing
      const strength = (value: number) => (!primary ? 0.062 : value % (step * 5) === 0 ? 0.19 : 0.095)
      if (a !== 0) line(c, point(a, y - extent), point(a, y + extent), 1, ink, strength(a))
      if (b !== 0) line(c, point(x - extent, b), point(x + extent, b), 1, ink, strength(b))
    }
  }
  if (state.planes)
    for (const i of dimensions) {
      const edge = unit(i).multiplyScalar(range + cam.target.length())
      line(c, cam.screen(edge), cam.screen(edge.negate()), 1.3, axis[i], 0.42)
    }
}
const directions: View[][] = [
  ['Right', 'Left'],
  ['Back', 'Front'],
  ['Top', 'Bottom'],
]
export function compass(c: CanvasRenderingContext2D, cam: Camera) {
  const center = new Vector2(54, 54),
    background = theme('surface')
  const marks = dimensions
    .flatMap((axis) =>
      [1, -1].map((sign) => {
        const offset = cam.direction(axis).multiplyScalar(38 * sign)
        return {
          point: center.clone().add(offset),
          axis,
          sign,
          view: directions[axis][sign === 1 ? 0 : 1],
          depth: unit(axis).applyQuaternion(cam.camera.quaternion.clone().invert()).z * sign,
        }
      }),
    )
    .sort((a, b) => a.depth - b.depth)
  for (const { axis, point, sign } of marks)
    line(c, center, point, 2, theme(axisColors[axis]), sign > 0 ? 0.9 : 0.38)
  for (const { axis, point, sign } of marks) {
    const color = theme(axisColors[axis])
    if (sign > 0) dot(c, point, 10, color, theme('accent-fg'), axes[axis])
    else dot(c, point, 5, background, color)
  }
  return marks.reverse()
}
export function negativeOutline(c: CanvasRenderingContext2D, cam: Camera, part: Part, selected: boolean) {
  const points = part.vertices.map((v) => cam.screen(vec(v)))
  // Shared edges of front-facing triangles cancel, leaving the silhouette, including holes.
  const edges = new Map<number, Set<number>>()
  for (const { indices } of triangles(part)) {
    const [a, b, d] = indices.map((i) => points[i])
    if ((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) >= -1e-8) continue
    indices.forEach((i, n) => {
      const j = indices[(n + 1) % 3]
      if (edges.get(j)?.delete(i)) return
      if (!edges.has(i)) edges.set(i, new Set())
      edges.get(i)!.add(j)
    })
  }
  // Follow connected edges so dashes continue across short segments on curves.
  const path = new Path2D()
  for (const [start, ends] of edges) {
    while (ends.size) {
      path.moveTo(points[start].x, points[start].y)
      let i = start
      while (edges.get(i)?.size) {
        const next = edges.get(i)!
        const j = next.values().next().value!
        next.delete(j)
        path.lineTo(points[j].x, points[j].y)
        i = j
      }
    }
  }
  c.save()
  c.setLineDash([7, 4])
  c.lineJoin = 'round'
  c.lineWidth = selected ? 3 : 2
  c.strokeStyle = theme('negative')
  c.stroke(path)
  c.restore()
  return path
}

export function handles(c: CanvasRenderingContext2D, cam: Camera, editor: Editor, anchor?: Point) {
  const { selection, tool } = editor.state
  const parts = chosen(editor.edit)
  const handles: { at: Vector2; axis: Axis }[] = []
  if (anchor) {
    dot(c, cam.screen(vec(anchor)), 6, theme('accent'), theme('surface'))
    return handles
  }
  if (!parts.length) return handles
  const accent = theme('accent'),
    paper = theme('surface')
  if (tool === 'Vertex') {
    const p = parts[0]
    const points = p.vertices.map((point) => cam.screen(vec(point)))
    for (const face of p.faces)
      face.forEach((a, i) => line(c, points[a], points[face[(i + 1) % face.length]], 0.8, accent, 0.16))
    points.forEach((pt, i) =>
      dot(c, pt, i === selection.vertex ? 6 : 3.5, i === selection.vertex ? accent : paper, accent),
    )
    if (selection.vertex === undefined) return handles
  } else if (tool === 'Face' && selection.face !== undefined) {
    const p = parts[0]
    c.beginPath()
    for (const i of p.faces[selection.face]) {
      const pt = cam.screen(vec(p.vertices[i]))
      c.lineTo(pt.x, pt.y)
    }
    c.closePath()
    c.strokeStyle = accent
    c.lineWidth = 2
    c.stroke()
    return handles
  } else if (!['Move', 'Scale', 'Rotate'].includes(tool)) return handles
  const center = cam.screen(pivot(editor.edit))
  for (const axis of dimensions) {
    const d = cam.direction(axis)
    if (d.length() < 0.1) continue
    const at = d.normalize().multiplyScalar(72).add(center)
    const color = theme(axisColors[axis])
    line(c, center, at, 5, paper, 0.78)
    line(c, center, at, 2.5, color)
    dot(c, at, 10, color, theme('accent-fg'), axes[axis])
    handles.push({ at, axis })
  }
  dot(c, center, 5, paper, theme('text'))
  return handles
}
