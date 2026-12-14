import { Vector3 } from 'three'
import { move, selected } from '../model/commands'
import { tools, shortcuts, type Editor } from './store'
import type { attach } from '../viewport/gestures'

const nudges: Record<string, [number, number, number]> = {
  ArrowLeft: [-1, 0, 0],
  ArrowRight: [1, 0, 0],
  ArrowUp: [0, 1, 0],
  ArrowDown: [0, -1, 0],
  PageUp: [0, 0, 1],
  PageDown: [0, 0, -1],
}
export function keyboard(
  editor: Editor,
  viewport: ReturnType<typeof attach>,
  save: () => void,
  open: () => void,
) {
  const keydown = (e: KeyboardEvent) => {
    const { project, selection, menu, help, busy, snap, tool } = editor.state
    if (help || busy || viewport.drawing() || e.target instanceof HTMLInputElement) return
    if (menu) {
      if (e.key === 'Escape') editor.update({ menu: undefined })
      return
    }
    const key = e.key.toUpperCase()
    if (e.metaKey || e.ctrlKey) {
      if (!['A', 'D', 'O', 'S', 'Z', 'Y'].includes(key)) return
      e.preventDefault()
      if (key === 'S') save()
      if (key === 'O') open()
      if (key === 'D') editor.action('Duplicate')
      if (key === 'Z' || key === 'Y') editor.history(e.shiftKey || key === 'Y')
      if (key === 'A')
        editor.update({
          ...selected(
            project,
            project.parts.filter((p) => !p.hidden),
          ),
          tool: 'Select',
        })
      return
    }
    const index = shortcuts.indexOf(key)
    if (index >= 0) editor.use(tools[index])
    if (e.key === '?') editor.update({ help: true })
    if (!selection.ids.length) return
    if (e.key === 'Delete' || e.key === 'Backspace') editor.action('Delete')
    if (nudges[e.key] && tool !== 'Face' && (tool !== 'Vertex' || selection.vertex !== undefined)) {
      e.preventDefault()
      const delta = new Vector3(...nudges[e.key]).multiplyScalar(e.altKey ? 0.1 : snap || 1)
      editor.commit(move(editor.edit, delta))
    }
  }
  window.addEventListener('keydown', keydown)
  return () => window.removeEventListener('keydown', keydown)
}
