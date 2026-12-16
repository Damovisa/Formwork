import { Vector2, Vector3 } from 'three'
import { append, chosen, move, rotate, sizeTo, type Edit } from '../model/commands'
import {
  bounds,
  dimensions,
  primitives,
  snap,
  vec,
  type Axis,
  type Part,
  type Point,
  type Primitive,
} from '../model/mesh'
import { primitive } from '../model/primitives'
import { placeText } from '../model/text'
import { tools, type Editor } from '../editor/store'
import { Camera, unit, type View } from './camera'
import { Renderer, type Canvases } from './renderer'

function local(e: MouseEvent, canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect()
  return new Vector2(e.clientX - rect.left, e.clientY - rect.top)
}
type Drag = {
  mode: 'orbit' | 'pan' | 'move' | 'rotate' | 'scale' | 'draw'
  start: Vector2
  edit: Edit
  azimuth: number
  elevation: number
  target: Vector3
  axis?: Axis
  shape?: Primitive
  anchor?: Point
  drawPoint?: Vector2
  changed: boolean
}
export function vertexAt(cam: Camera, parts: Part[], point: Vector2) {
  let distance = 10,
    depth = Infinity,
    best: { part: Part; index: number } | undefined
  const projected = new Vector3()
  for (const part of parts) {
    if (part.hidden) continue
    part.vertices.forEach((pt, index) => {
      projected.fromArray(pt).project(cam.camera)
      const x = ((1 + projected.x) * cam.width) / 2,
        y = ((1 - projected.y) * cam.height) / 2
      const d = Math.hypot(x - point.x, y - point.y)
      if (d < distance - 0.01 || (Math.abs(distance - d) < 0.01 && projected.z < depth)) {
        best = { part, index }
        distance = d
        depth = projected.z
      }
    })
  }
  return best
}
export function drawShape(
  cam: Camera,
  kind: Primitive,
  from: Vector2,
  to: Vector2,
  step: number,
  anchor?: Point,
  uniform = false,
) {
  const [i, j] = cam.planarAxes,
    k = cam.normal
  const a = anchor ?? cam.plane(from).toArray(),
    b = cam.plane(to, anchor?.[k])
  const center: Point = [0, 0, 0],
    size: Point = [0, 0, 0],
    direction: Point = [0, 0, 0]
  const click = from.distanceTo(to) < 4
  for (const axis of [i, j]) {
    center[axis] = anchor ? a[axis] : snap(a[axis], step)
    const delta = click ? 0 : b.getComponent(axis) - center[axis]
    const extent = snap(delta, step)
    direction[axis] = Math.sign(uniform ? delta : extent) || 1
    size[axis] = click ? 20 : Math.max(step || 0.05, Math.abs(extent))
  }
  if (uniform) size.fill(Math.max(size[i], size[j]))
  else {
    const depth = Math.min(size[i], size[j]) * (kind === 'Torus' ? 0.3 : 1)
    size[k] = Math.max(step || 0.05, snap(depth, step))
  }
  if (!click || anchor) {
    for (const axis of [i, j]) center[axis] += (direction[axis] * size[axis]) / 2
  }
  center[k] = (anchor?.[k] ?? 0) + size[k] / 2
  return primitive(kind, center, size, '#629ada', anchor)
}
export function attach(editor: Editor, layers: Canvases, onTextPlaced: () => void) {
  const renderer = new Renderer(editor, layers)
  const cam = renderer.cam,
    canvas = layers.overlay,
    events = new AbortController(),
    options = { signal: events.signal }
  let drag: Drag | undefined,
    marker: Point | undefined,
    space = false,
    frame = 0
  const render = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        renderer.draw(marker)
      })
  }
  function showAnchor(point?: Point) {
    if (marker === point) return
    marker = point
    render()
  }
  const refresh = () => {
    cam.update()
    editor.update({ zoom: Math.round(cam.zoom), menu: undefined })
  }
  const view = (name: View) => {
    cam.view(name, renderer.visible)
    refresh()
  }
  const fit = () => {
    const parts = chosen(editor.edit)
    cam.fit(parts.length ? parts : renderer.visible)
    refresh()
  }
  const zoom = (factor: number, point?: Vector2) => {
    const x = (point?.x ?? cam.width / 2) - cam.width / 2,
      y = (point?.y ?? cam.height / 2) - cam.height / 2
    const before = cam.delta(x, y)
    cam.zoom = Math.min(3000, Math.max(5, cam.zoom * factor))
    cam.target.add(before.sub(cam.delta(x, y)))
    refresh()
  }
  const unsubscribe = editor.subscribe(() => {
    if (!drag) marker = undefined
    render()
  })
  const observer = new ResizeObserver(() => {
    renderer.resize()
    render()
  })
  observer.observe(canvas)
  function mark(e: MouseEvent) {
    const p = local(e, layers.compass)
    return renderer.marks.find((m) => m.point.distanceTo(p) < 13)
  }
  layers.compass.addEventListener('click', (e) => view(mark(e)?.view ?? 'Home'), options)
  layers.compass.addEventListener(
    'mousemove',
    (e) => {
      layers.compass.title = mark(e)?.view ?? 'Home'
    },
    options,
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!drag) zoom(Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.0017), local(e, canvas))
    },
    { ...options, passive: false },
  )
  canvas.addEventListener(
    'contextmenu',
    (e) => {
      e.preventDefault()
      if (drag) return
      const hit = renderer.pick(local(e, canvas))
      editor.use('Select')
      if (hit && !editor.state.selection.ids.includes(hit.part.id)) editor.select(hit.part)
      if (editor.state.selection.ids.length)
        editor.update({ menu: { type: 'object', x: e.clientX, y: e.clientY } })
    },
    options,
  )
  function snapTarget(point: Vector2, alt: boolean) {
    if (alt || !editor.state.snap) return
    const hit = vertexAt(cam, editor.state.project.parts, point)
    if (!hit) return
    const vertex = hit.part.vertices[hit.index]
    const v = vec(vertex)
    const surface = renderer.pickSurface(cam.screen(v))
    if (surface && v.sub(surface.point).dot(cam.camera.getWorldDirection(new Vector3())) > 0.0001)
      return
    return vertex
  }
  function axisAt(point: Vector2) {
    return renderer.axes.find((a) => a.at.distanceTo(point) < 14)?.axis
  }
  canvas.addEventListener(
    'pointerleave',
    () => {
      if (!drag) showAnchor()
    },
    options,
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button === 2 || drag || editor.state.busy || (e.ctrlKey && e.button === 0)) return
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
      const start = local(e, canvas),
        { tool } = editor.state
      const axis = axisAt(start)
      const begin = (mode: Drag['mode'], shape?: Primitive) => {
        canvas.setPointerCapture(e.pointerId)
        drag = {
          mode,
          shape,
          anchor: shape && snapTarget(start, e.altKey),
          start,
          axis,
          edit: editor.edit,
          changed: false,
          azimuth: cam.azimuth,
          elevation: cam.elevation,
          target: cam.target.clone(),
        }
        showAnchor(drag.anchor)
      }
      if (e.button === 1 || space || tool === 'Pan') return begin('pan')
      if (tool === 'Text') return begin('orbit')
      const shape = primitives.find((s) => s === tool)
      if (shape) return begin('draw', shape)
      if (axis !== undefined)
        return begin(tool === 'Rotate' ? 'rotate' : tool === 'Scale' ? 'scale' : 'move')
      if (tool === 'Vertex') {
        const vertex = vertexAt(cam, chosen(editor.edit), start)
        if (vertex) {
          editor.select(vertex.part, false, undefined, vertex.index)
          return begin('move')
        }
      }
      const hit = renderer.pick(start)
      if (!hit) return begin(e.shiftKey ? 'pan' : 'orbit')
      if (tool === 'Face') {
        if (hit.face === undefined) return editor.notify('Cut walls use the object color.')
        return editor.select(hit.part, false, hit.face)
      }
      if (tool === 'Vertex') return editor.select(hit.part)
      if (e.shiftKey || e.metaKey) return editor.select(hit.part, true)
      if (!editor.state.selection.ids.includes(hit.part.id)) editor.select(hit.part)
      begin(tool === 'Rotate' ? 'rotate' : tool === 'Scale' ? 'scale' : 'move')
    },
    options,
  )
  function preview(d: Drag, point: Vector2, e: PointerEvent | KeyboardEvent) {
    const { start, axis, edit, mode, shape } = d
    const step = e.altKey ? 0 : editor.state.snap
    if (shape) {
      d.drawPoint = point
      const part = drawShape(cam, shape, start, point, step, d.anchor, e.shiftKey)
      if (editor.state.drawNegative) part.negative = true
      part.name = `${shape} ${edit.project.parts.filter((p) => p.kind === shape).length + 1}`
      return append(edit, [part])
    }
    const delta = point.clone().sub(start)
    const dir = axis === undefined ? null : cam.direction(axis)
    const length = dir ? dir.dot(delta) / Math.max(0.01, dir.lengthSq()) : delta.x - delta.y
    if (mode === 'rotate') return rotate(edit, axis, snap(length * 0.65, step ? 5 : 0))
    if (mode === 'scale') {
      const size = bounds(chosen(edit)).size.toArray()
      const factor = Math.max(0.01, 1 + length / 100)
      for (const i of dimensions)
        if (axis === undefined || i === axis)
          size[i] = Math.max(step || 0.01, snap(size[i] * factor, step))
      return sizeTo(edit, size)
    }
    const change =
      axis === undefined
        ? cam.plane(point).sub(cam.plane(start))
        : unit(axis).multiplyScalar(length / cam.scale)
    return move(edit, new Vector3(...change.toArray().map((v) => snap(v, step))))
  }
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const p = local(e, canvas)
      if (!drag) {
        const { tool } = editor.state
        const drawing = !tools.some((t) => t === tool)
        showAnchor(!space && drawing && tool !== 'Text' ? snapTarget(p, e.altKey) : undefined)
        canvas.style.cursor =
          space || tool === 'Pan'
            ? 'grab'
            : drawing || tool === 'Face'
              ? 'crosshair'
              : axisAt(p) !== undefined ||
                  renderer.pick(p) ||
                  (tool === 'Vertex' && vertexAt(cam, chosen(editor.edit), p))
                ? 'move'
                : 'default'
        return
      }
      const { start, mode, target, azimuth, elevation } = drag
      if (!drag.changed && p.distanceTo(start) < 4) return
      drag.changed = true
      const dx = p.x - start.x,
        dy = p.y - start.y
      if (mode === 'orbit' || mode === 'pan') {
        canvas.style.cursor = 'grabbing'
        if (mode === 'orbit') {
          cam.azimuth = azimuth - dx * 0.008
          cam.elevation = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, elevation + dy * 0.008))
        } else cam.target.copy(target).sub(cam.delta(dx, dy))
        cam.update()
        render()
      } else editor.update(preview(drag, p, e))
    },
    options,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
      const d = drag
      drag = undefined
      showAnchor()
      canvas.style.cursor = ''
      if (d.mode === 'orbit' || d.mode === 'pan') {
        if (d.mode === 'orbit' && !d.changed && editor.state.tool === 'Text') {
          const hit = renderer.pickSurface(d.start)
          if (!hit) return editor.notify('Click a surface to place text.')
          try {
            const part = placeText(hit.mesh, hit.meshFace, editor.state.drawNegative)
            editor.commit(append(editor.edit, [part]))
            editor.use('Select')
            onTextPlaced()
          } catch (error) {
            editor.notify(error instanceof Error ? error.message : String(error))
          }
          return
        }
        if (d.mode === 'orbit' && !d.changed) editor.select()
        return
      }
      if (d.shape || d.changed) {
        editor.commit(preview(d, local(e, canvas), e), d.edit)
        if (d.shape) editor.use('Move')
      }
    },
    options,
  )
  function cancel() {
    showAnchor()
    if (drag) {
      editor.update(drag.edit)
      drag = undefined
    }
    space = false
    canvas.style.cursor = ''
  }
  canvas.addEventListener('pointercancel', cancel, options)
  window.addEventListener('blur', cancel, options)
  function updateDrawConstraint(e: KeyboardEvent) {
    if (drag?.drawPoint && e.key === 'Shift' && !e.repeat)
      editor.update(preview(drag, drag.drawPoint, e))
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.target instanceof HTMLInputElement || editor.state.help) return
      if (e.key === 'Escape') {
        if (drag) cancel()
        else if (!editor.state.menu) editor.use('Select')
        return
      }
      if (drag) {
        updateDrawConstraint(e)
        if (e.metaKey || e.ctrlKey) e.preventDefault()
        return
      }
      if (e.altKey || e.code === 'Space') showAnchor()
      if (e.code === 'Space') {
        space = true
        e.preventDefault()
      }
      if (!e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'f') fit()
      if (e.key === 'Home') view('Home')
    },
    options,
  )
  window.addEventListener(
    'keyup',
    (e) => {
      updateDrawConstraint(e)
      if (e.code === 'Space') space = false
    },
    options,
  )
  return {
    view,
    fit,
    zoom,
    render,
    drawing: () => !!drag,
    destroy() {
      events.abort()
      observer.disconnect()
      unsubscribe()
      cancelAnimationFrame(frame)
      renderer.destroy()
    },
  }
}
export type Viewport = Pick<ReturnType<typeof attach>, 'zoom' | 'fit' | 'view'>
