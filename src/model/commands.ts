import { Vector3 } from 'three'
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
  const keep = replace ? project.parts.filter((p) => !selection.ids.includes(p.id)) : project.parts
  return selected({ ...project, parts: [...keep, ...parts] }, parts)
}
export function duplicate(edit: Edit) {
  const groups = new Map<string, string>()
  return append(
    edit,
    chosen(edit).map((p) => {
      if (p.group && !groups.has(p.group)) groups.set(p.group, id())
      return {
        ...transform(p, (v) => v.add(new Vector3(5, 5, 0))),
        id: id(),
        name: p.name + ' copy',
        group: p.group ? groups.get(p.group) : undefined,
      }
    }),
  )
}
export function move(edit: Edit, delta: Vector3) {
  return modify(edit, (p) => transform(p, (v) => v.add(delta), edit.selection.vertex))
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
  return modify(edit, (part) => {
    const delta = shifts.get(part.id)
    return delta ? transform(part, (v) => v.add(delta)) : part
  })
}

export function resize(edit: Edit, factors: Point) {
  const center = pivot(edit)
  const scale = vec(factors)
  return modify(edit, (p) => transform(p, (v) => v.sub(center).multiply(scale).add(center)))
}
export function rotate(edit: Edit, axis: Axis, degrees: number) {
  const center = pivot(edit),
    unit = new Vector3().setComponent(axis, 1)
  return modify(edit, (p) =>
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
