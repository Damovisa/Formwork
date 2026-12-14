import { Vector2, Vector3 } from 'three'
import { append, chosen, move, rotate, sizeTo, type Edit } from '../model/commands'
import {
  bounds,
  dimensions,
  primitives,
  snap,
  vec,
  type Axis,
  type Point,
  type Primitive,
} from '../model/mesh'
import { primitive } from '../model/primitives'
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
  changed: boolean
}
export function drawShape(cam: Camera, kind: Primitive, from: Vector2, to: Vector2, step: number) {
  const a = cam.plane(from),
    b = cam.plane(to)
  const center: Point = [0, 0, 0],
    size: Point = [0, 0, 0]
  const [i, j] = cam.planarAxes,
    k = cam.normal
  const click = from.distanceTo(to) < 4
  for (const axis of [i, j]) {
    const start = snap(a.getComponent(axis), step)
    const extent = snap(b.getComponent(axis) - start, step)
    size[axis] = click ? 20 : Math.max(step || 0.05, Math.abs(extent))
    center[axis] = click ? start : start + ((Math.sign(extent) || 1) * size[axis]) / 2
  }
  size[k] = Math.max(step || 0.05, snap(Math.min(size[i], size[j]) * (kind === 'Torus' ? 0.3 : 1), step))
  center[k] = size[k] / 2
  return primitive(kind, center, size, '#629ada')
}
export function attach(editor: Editor, layers: Canvases) {
  const renderer = new Renderer(editor, layers)
  const cam = renderer.cam,
    canvas = layers.overlay,
    events = new AbortController(),
    options = { signal: events.signal }
  let drag: Drag | undefined,
    space = false,
    frame = 0
  const render = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        renderer.draw()
      })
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
  const unsubscribe = editor.subscribe(render)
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
  function vertexAt(point: Vector2) {
    const p = chosen(editor.edit)[0]
    if (!p) return
    let distance = 10,
      best: number | undefined,
      depth = Infinity
    p.vertices.forEach((pt, i) => {
      const d = cam.screen(vec(pt)).distanceTo(point)
      const z = vec(pt).project(cam.camera).z
      if (d < distance - 0.01 || (Math.abs(distance - d) < 0.01 && z < depth)) {
        best = i
        distance = d
        depth = z
      }
    })
    return best
  }
  function axisAt(point: Vector2) {
    return renderer.axes.find((a) => a.at.distanceTo(point) < 14)?.axis
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button === 2 || drag || editor.state.busy || (e.ctrlKey && e.button === 0)) return
      const start = local(e, canvas),
        { tool } = editor.state
      const axis = axisAt(start)
      const begin = (mode: Drag['mode'], shape?: Primitive) => {
        canvas.setPointerCapture(e.pointerId)
        drag = {
          mode,
          shape,
          start,
          axis,
          edit: editor.edit,
          changed: false,
          azimuth: cam.azimuth,
          elevation: cam.elevation,
          target: cam.target.clone(),
        }
      }
      if (e.button === 1 || space || tool === 'Pan') return begin('pan')
      if (primitives.some((s) => s === tool))
        return begin(
          'draw',
          primitives.find((s) => s === tool),
        )
      if (axis !== undefined)
        return begin(tool === 'Rotate' ? 'rotate' : tool === 'Scale' ? 'scale' : 'move')
      if (tool === 'Vertex') {
        const vertex = vertexAt(start)
        if (vertex !== undefined) {
          editor.select(chosen(editor.edit)[0], false, undefined, vertex)
          return begin('move')
        }
      }
      const hit = renderer.pick(start)
      if (!hit) return begin(e.shiftKey ? 'pan' : 'orbit')
      if (tool === 'Face') return editor.select(hit.part, false, hit.face)
      if (tool === 'Vertex') return editor.select(hit.part)
      if (e.shiftKey || e.metaKey) return editor.select(hit.part, true)
      if (!editor.state.selection.ids.includes(hit.part.id)) editor.select(hit.part)
      begin(tool === 'Rotate' ? 'rotate' : tool === 'Scale' ? 'scale' : 'move')
    },
    options,
  )
  function preview(d: Drag, point: Vector2, step: number) {
    const { start, axis, edit, mode, shape } = d
    const delta = point.clone().sub(start)
    if (shape) {
      const part = drawShape(cam, shape, start, point, step)
      part.name = `${shape} ${edit.project.parts.filter((p) => p.kind === shape).length + 1}`
      return append(edit, [part])
    }
    const dir = axis === undefined ? null : cam.direction(axis)
    const length = dir ? dir.dot(delta) / Math.max(0.01, dir.lengthSq()) : delta.x - delta.y
    if (mode === 'rotate') return rotate(edit, axis ?? 2, snap(length * 0.65, step ? 5 : 0))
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
        canvas.style.cursor =
          space || tool === 'Pan'
            ? 'grab'
            : !tools.some((t) => t === tool) || tool === 'Face'
              ? 'crosshair'
              : axisAt(p) !== undefined ||
                  renderer.pick(p) ||
                  (tool === 'Vertex' && vertexAt(p) !== undefined)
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
      } else editor.update(preview(drag, p, e.altKey ? 0 : editor.state.snap))
    },
    options,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
      const d = drag
      drag = undefined
      canvas.style.cursor = ''
      if (d.mode === 'orbit' || d.mode === 'pan') {
        if (d.mode === 'orbit' && !d.changed) editor.select()
        return
      }
      if (d.shape || d.changed) {
        editor.commit(preview(d, local(e, canvas), e.altKey ? 0 : editor.state.snap), d.edit)
        if (d.shape) editor.use('Move')
      }
    },
    options,
  )
  function cancel() {
    if (drag) {
      editor.update(drag.edit)
      drag = undefined
    }
    space = false
    canvas.style.cursor = ''
  }
  canvas.addEventListener('pointercancel', cancel, options)
  window.addEventListener('blur', cancel, options)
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
        if (e.metaKey || e.ctrlKey) e.preventDefault()
        return
      }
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
      if (e.code === 'Space') space = false
    },
    options,
  )
  return {
    view,
    fit,
    zoom,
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
