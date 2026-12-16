import { Vector3 } from 'three'
import { rotateText } from './text'
import {
  bounds,
  dimensions,
  id,
  transform,
  vec,
  type Axis,
  type Part,
  type Point,
  type Project,
} from './mesh'

export type Selection = { ids: string[]; vertex?: number; face?: number }
export type Edit = { project: Project; selection: Selection }
export const chosen = ({ project, selection }: Edit) =>
  project.parts.filter((p) => selection.ids.includes(p.id))
export const selected = (project: Project, parts: Part[]): Edit => ({
  project,
  selection: { ids: parts.map((p) => p.id) },
})
export function pivot(edit: Edit) {
  const parts = chosen(edit)
  return edit.selection.vertex === undefined
    ? bounds(parts).center
    : vec(parts[0].vertices[edit.selection.vertex])
}
export function modify(edit: Edit, fn: (p: Part) => Part): Edit {
  const { project, selection } = edit
  return {
    selection,
    project: { ...project, parts: project.parts.map((p) => (selection.ids.includes(p.id) ? fn(p) : p)) },
  }
}
export function append(edit: Edit, parts: Part[], replace = false) {
  const { project, selection } = edit
  const keep = replace
    ? project.parts.filter((p) => !selection.ids.includes(p.id)).map((p) =>
        p.text?.host && selection.ids.includes(p.text.host)
          ? { ...p, text: { ...p.text, host: undefined } }
          : p,
      )
    : project.parts
  return selected({ ...project, parts: [...keep, ...parts] }, parts)
}
export function reidentify(parts: Part[]) {
  const ids = new Map(parts.map((p) => [p.id, id()]))
  const groups = new Map<string, string>()
  return parts.map((p) => {
    if (p.group && !groups.has(p.group)) groups.set(p.group, id())
    const copy = { ...p, id: ids.get(p.id)!, group: p.group ? groups.get(p.group) : undefined }
    if (p.text?.host) copy.text = { ...p.text, host: ids.get(p.text.host) }
    return copy
  })
}
export function duplicate(edit: Edit) {
  return append(
    edit,
    reidentify(chosen(edit)).map((p) => ({
      ...transform(p, (v) => v.add(new Vector3(5, 5, 0))),
      name: p.name + ' copy',
    })),
  )
}

function transformObjects(edit: Edit, change: (p: Part, id: string) => Part): Edit {
  const { project, selection } = edit
  const ids = new Set(selection.ids)
  const parts = project.parts.map((p) => {
    const host = p.text?.host
    if (host && ids.has(host) && !ids.has(p.id)) return change(p, host)
    if (!ids.has(p.id)) return p
    const next = change(p, p.id)
    if (next !== p && host && !ids.has(host) && next.text)
      return { ...next, text: { ...next.text, host: undefined } }
    return next
  })
  return { project: { ...project, parts }, selection }
}
export function move(edit: Edit, delta: Vector3) {
  const translate = (v: Vector3) => v.add(delta)
  if (edit.selection.vertex !== undefined)
    return modify(edit, (p) => transform(p, translate, edit.selection.vertex))
  return transformObjects(edit, (p) => transform(p, translate))
}

export const alignments = ['Min', 'Center', 'Max'] as const
export type Alignment = (typeof alignments)[number]

// Keep selection order, not scene order. Each group has one bounding box.
export function alignmentUnits({ project, selection }: Edit) {
  const byId = new Map(project.parts.map((part) => [part.id, part]))
  const units = new Map<string, Part[]>()
  for (const id of selection.ids) {
    const part = byId.get(id)
    if (!part || part.hidden) continue
    const key = part.group ? `group:${part.group}` : `part:${id}`
    const unit = units.get(key)
    if (unit) unit.push(part)
    else units.set(key, [part])
  }
  return [...units.values()]
}

export function align(edit: Edit, axis: Axis, alignment: Alignment): Edit {
  const units = alignmentUnits(edit)
  const reference = units.pop()
  if (!reference || !units.length) return edit

  function coordinate(parts: Part[]) {
    const { box, center } = bounds(parts)
    const point = alignment === 'Center' ? center : alignment === 'Min' ? box.min : box.max
    return point.getComponent(axis)
  }

  const target = coordinate(reference)
  const shifts = new Map<string, Vector3>()
  for (const unit of units) {
    const distance = target - coordinate(unit)
    if (Math.abs(distance) < 1e-9) continue
    const delta = new Vector3().setComponent(axis, distance)
    for (const part of unit) shifts.set(part.id, delta)
  }
  if (!shifts.size) return edit
  return transformObjects(edit, (part, id) => {
    const delta = shifts.get(id)
    return delta ? transform(part, (v) => v.add(delta)) : part
  })
}

export function resize(edit: Edit, factors: Point) {
  const center = pivot(edit)
  const scale = vec(factors)
  return transformObjects(edit, (p) => transform(p, (v) => v.sub(center).multiply(scale).add(center)))
}
export function rotate(edit: Edit, axis: Axis | undefined, degrees: number) {
  const parts = chosen(edit)
  const text = parts.length === 1 && parts[0].text
  if (text) {
    const direction = axis === undefined ? 1 : text.normal[axis]
    if (Math.abs(direction) > 1 - 1e-8)
      return modify(edit, (p) => rotateText(p, degrees * Math.sign(direction)))
  }
  const center = pivot(edit),
    unit = new Vector3().setComponent(axis ?? 2, 1)
  return transformObjects(edit, (p) =>
    transform(p, (v) =>
      v
        .sub(center)
        .applyAxisAngle(unit, (degrees * Math.PI) / 180)
        .add(center),
    ),
  )
}
export function sizeTo(edit: Edit, size: Point) {
  const current = bounds(chosen(edit)).size.toArray()
  const scale: Point = [1, 1, 1]
  for (const i of dimensions) if (current[i] > 0) scale[i] = size[i] / current[i]
  return resize(edit, scale)
}

export function matchSize(edit: Edit, axis?: Axis): Edit | undefined {
  const units = alignmentUnits(edit)
  if (units.length !== 2) return edit
  const [subject, reference] = units
  const size = bounds(subject).size.toArray()
  const target = bounds(reference).size.toArray()
  let changed = false
  for (const i of axis === undefined ? dimensions : [axis]) {
    if (Math.abs(size[i] - target[i]) < 1e-9) continue
    // Scaling cannot give a flat mesh thickness or safely flatten a solid.
    if (!size[i] || !target[i]) return undefined
    size[i] = target[i]
    changed = true
  }
  if (!changed) return edit
  const resized = sizeTo(selected(edit.project, subject), size)
  return { project: resized.project, selection: edit.selection }
}
