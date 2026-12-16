import { id, vec, type Part, type Primitive, type Project } from '../model/mesh'
import { append, chosen, duplicate, modify, selected, type Edit } from '../model/commands'
import { loadKernel } from './wasm'
import { union } from '../model/union'

export const tools = ['Select', 'Move', 'Rotate', 'Scale', 'Vertex', 'Face', 'Pan'] as const
export const shortcuts = ['V', 'M', 'R', 'S', 'E', 'P', 'H']
export type Tool = (typeof tools)[number] | Primitive | 'Text'
export const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]
export const styles = ['glass', 'classic', 'studio'] as const
export type Style = (typeof styles)[number]
export type Menu = {
  x: number
  y: number
  above?: boolean
  type: 'object' | 'file' | 'export' | 'view' | 'grid' | 'theme'
}
export function openMenu(editor: Editor, type: Menu['type'], el: HTMLElement, above = false) {
  const rect = el.getBoundingClientRect()
  editor.update({
    menu:
      editor.state.menu?.type === type
        ? undefined
        : { type, x: rect.left, y: above ? rect.top - 6 : rect.bottom + 6, above },
  })
}
type State = Edit & {
  tool: Tool
  theme: Theme
  style: Style
  drawNegative: boolean
  cutError?: string
  snap: number
  grid: boolean
  planes: boolean
  negativeOutlines: boolean
  menu?: Menu
  message?: string
  busy?: string
  zoom: number
  help: boolean
  viewError?: string
}
export class Editor {
  private listeners = new Set<() => void>()
  private past: Edit[] = []
  private future: Edit[] = []
  private saved = new WeakSet<Project>()
  private timer?: number
  state: State
  constructor(project: Project, theme: Theme = 'system', style: Style = 'glass') {
    this.saved.add(project)
    this.state = {
      ...selected(project, project.parts.slice(0, 1)),
      tool: 'Select',
      theme,
      style,
      drawNegative: false,
      snap: 1,
      grid: true,
      planes: true,
      negativeOutlines: true,
      zoom: 100,
      help: false,
    }
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  snapshot = () => this.state
  update(patch: Partial<State>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((fn) => fn())
  }
  get edit(): Edit {
    const { project, selection } = this.state
    return { project, selection }
  }
  get canUndo() {
    return this.past.length > 0
  }
  get canRedo() {
    return this.future.length > 0
  }
  get hasUnsavedChanges() {
    return !this.saved.has(this.state.project)
  }
  markSaved() {
    this.saved.add(this.state.project)
  }
  commit(next: Edit, previous = this.edit) {
    if (next.project === previous.project) return
    this.past.push(previous)
    if (this.past.length > 80) this.past.shift()
    this.future = []
    this.update({ ...next, menu: undefined })
  }
  history(redo = false) {
    const next = (redo ? this.future : this.past).pop()
    if (!next) return
    const target = redo ? this.past : this.future
    target.push(this.edit)
    this.update({
      ...next,
      tool:
        next.selection.vertex !== undefined
          ? 'Vertex'
          : next.selection.face !== undefined
            ? 'Face'
            : 'Select',
      menu: undefined,
    })
  }
  use(tool: Tool) {
    let { ids } = this.state.selection
    if (tool === 'Face' || tool === 'Vertex') ids = ids.slice(0, 1)
    else if (ids.length === 1) {
      const group = chosen(this.edit)[0]?.group
      if (group)
        ids = this.state.project.parts.filter((p) => !p.hidden && p.group === group).map((p) => p.id)
    }
    this.update({ tool, selection: { ids }, menu: undefined })
  }
  select(part?: Part, extend = false, face?: number, vertex?: number) {
    if (!part) return this.update({ selection: { ids: [] } })
    const { tool, project, selection } = this.state
    if (tool === 'Face' || tool === 'Vertex')
      return this.update({ selection: { ids: [part.id], face, vertex } })
    const ids = project.parts
      .filter((p) => p === part || (part.group && p.group === part.group && !p.hidden))
      .map((p) => p.id)
    const next = new Set(extend ? selection.ids : [])
    const remove = next.has(part.id)
    ids.forEach((i) => (remove ? next.delete(i) : next.add(i)))
    this.update({ selection: { ids: [...next] } })
  }
  setNegative(negative: boolean) {
    if (!chosen(this.edit).some((p) => !!p.negative !== negative)) return
    this.commit(
      modify(this.edit, (p) => {
        if (!!p.negative === negative) return p
        if (!p.text) return { ...p, negative }
        const depth = negative ? -p.text.thickness : p.text.thickness
        const delta = vec(p.text.normal).multiplyScalar(depth)
        return { ...p, negative, vertices: p.vertices.map((v) => vec(v).add(delta).toArray()) }
      }),
    )
  }
  paint(color: string) {
    const { face } = this.state.selection
    if (!this.state.selection.ids.length || (this.state.tool === 'Face' && face === undefined)) return
    this.commit(
      modify(this.edit, (p) => {
        if (p.negative) return p
        return face === undefined ? { ...p, color, paint: {} } : { ...p, paint: { ...p.paint, [face]: color } }
      }),
    )
  }
  action(action: 'Duplicate' | 'Delete' | 'Group' | 'Ungroup' | 'Union') {
    if (!this.state.selection.ids.length) return
    if (this.state.tool === 'Vertex' || this.state.tool === 'Face')
      return this.notify('Switch to Select to edit whole objects.')
    const edit = this.edit
    if (action === 'Union') return void this.fuse(edit)
    if (action === 'Delete') this.commit(append(edit, [], true))
    else if (action === 'Duplicate') this.commit(duplicate(edit))
    else {
      const group = action === 'Group' ? id() : undefined
      this.commit(modify(edit, (p) => ({ ...p, group })))
    }
  }
  private async fuse(edit: Edit) {
    const parts = chosen(edit)
    if (parts.length < 2 || this.state.busy) return
    this.update({ busy: 'Combining solids...', menu: undefined })
    try {
      const merged = union(await loadKernel(), parts)
      if (this.state.project !== edit.project)
        throw new Error('The model changed. Select the parts and try again.')
      this.commit(append(edit, [merged], true))
      this.notify('Union created')
    } catch (error) {
      this.notify(`Could not combine parts: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      this.update({ busy: undefined })
    }
  }
  notify(message: string) {
    window.clearTimeout(this.timer)
    this.update({ message })
    this.timer = window.setTimeout(() => this.update({ message: undefined }), 4000)
  }
}
