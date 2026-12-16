import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Boxes,
  Check,
  ChevronRight,
  Combine,
  Copy,
  FileInput,
  FilePlus2,
  FolderOpen,
  Group,
  Save,
  Trash2,
  Ungroup,
  X,
} from 'lucide-react'
import { chosen } from '../model/commands'
import { samples } from '../model/example'
import type { Project } from '../model/mesh'
import { styles, themes, type Editor } from '../editor/store'
import { exportModel, formats, type Format } from '../io/files'
import { views, type View } from '../viewport/camera'
import type { Viewport } from '../viewport/gestures'
import { Separator } from './ui/separator'
import { Alignment } from './Alignment'

function positionMenu(el: HTMLElement, x: number, y: number) {
  el.style.left = Math.max(6, Math.min(x, innerWidth - el.offsetWidth - 8)) + 'px'
  el.style.top = Math.max(6, Math.min(y, innerHeight - el.offsetHeight - 8)) + 'px'
}

function SampleMenu({ children, disabled }: { children: ReactNode; disabled: boolean }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const flyout = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number>(undefined)
  const [mode, setMode] = useState<'hover' | 'focus'>()
  useLayoutEffect(() => () => window.clearTimeout(closeTimer.current), [])
  useLayoutEffect(() => {
    const el = flyout.current
    if (!el || !trigger.current) return
    const rect = trigger.current.getBoundingClientRect()
    const fitsRight = rect.right + el.offsetWidth <= innerWidth - 8
    const fitsLeft = rect.left - el.offsetWidth >= 8
    const x = !fitsRight && fitsLeft ? rect.left - el.offsetWidth : rect.right
    const y = fitsRight || fitsLeft ? rect.top - 7 : rect.bottom
    positionMenu(el, x, y)
    if (mode === 'focus') el.querySelector('button')?.focus({ preventScroll: true })
  }, [mode])
  return (
    <div
      role="none"
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={() => {
        // Allow diagonal travel from the trigger to the last sample.
        if (mode === 'hover') closeTimer.current = window.setTimeout(() => setMode(undefined), 350)
      }}
      onBlur={(e) => {
        if (!flyout.current?.contains(e.relatedTarget) && e.relatedTarget !== trigger.current)
          setMode(undefined)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' && e.target === trigger.current) {
          e.preventDefault()
          setMode('focus')
        } else if (mode && (e.key === 'ArrowLeft' || e.key === 'Escape')) {
          e.preventDefault()
          e.stopPropagation()
          setMode(undefined)
          trigger.current?.focus()
        }
      }}
    >
      <button
        ref={trigger}
        role="menuitem"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={!!mode}
        onPointerEnter={() => !disabled && setMode((current) => current ?? 'hover')}
        onClick={() => setMode('focus')}
      >
        <Boxes />
        <span className="grow">Load sample</span>
        <ChevronRight size={15} />
      </button>
      {mode &&
        createPortal(
          <div ref={flyout} role="menu" aria-label="Load sample" className="menu floating">
            {children}
          </div>,
          document.body,
        )}
    </div>
  )
}

export function Menus({
  editor,
  viewport,
  load,
  save,
  open,
  importModel,
}: {
  editor: Editor
  viewport?: Viewport
  load: (project: Project, title: string) => void
  save: () => void
  open: () => void
  importModel: () => void
}) {
  const { menu, snap, project, busy } = editor.state
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const el = ref.current
    positionMenu(el, menu.x, menu.above ? menu.y - el.offsetHeight : menu.y)
    el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [menu])
  if (!menu) return null
  const parts = chosen(editor.edit)
  function toggle(label: string, setting: 'grid' | 'planes' | 'negativeOutlines') {
    const checked = editor.state[setting]
    return (
      <button
        role="menuitemcheckbox"
        aria-checked={checked}
        onClick={() => editor.update({ menu: undefined, [setting]: !checked })}
      >
        {checked ? <Check /> : <span />}
        <span>{label}</span>
      </button>
    )
  }
  function remember(key: string, value: string, label: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      editor.notify(`${label} changed, but this browser could not save it.`)
    }
  }
  function item(label: string, action: () => void, icon?: ReactNode, disabled = false, detail?: string) {
    return (
      <button
        role="menuitem"
        disabled={disabled}
        key={label}
        onClick={() => {
          editor.update({ menu: undefined })
          action()
        }}
      >
        {icon}
        <span>
          {label}
          {detail && <small>{detail}</small>}
        </span>
      </button>
    )
  }
  return (
    <div
      role="menu"
      className="menu floating"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === ' ') e.stopPropagation()
        if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
        e.preventDefault()
        const activeMenu = document.activeElement?.closest('[role="menu"]') ?? e.currentTarget
        const buttons = Array.from(activeMenu.querySelectorAll('button:not(:disabled)'))
        const index = buttons.indexOf(document.activeElement!)
        const next = buttons[(index + (e.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length]
        if (next instanceof HTMLElement) next.focus()
      }}
    >
      {menu.type === 'file' && (
        <>
          {item(
            'New project',
            () => load({ version: 1, name: 'Untitled', parts: [] }, 'Start a new project'),
            <FilePlus2 />,
            !!busy,
          )}
          {item('Open project', open, <FolderOpen />, !!busy)}
          {item('Save project', save, <Save />)}
          <Separator />
          {item(
            'Import model',
            importModel,
            <FileInput />,
            !!busy,
            'STL, OBJ, ZIP, GLB or Formwork',
          )}
          <SampleMenu disabled={!!busy}>
            {samples.map(({ name, create }) => item(name, () => load(create(), `Load "${name}"`)))}
          </SampleMenu>
        </>
      )}
      {menu.type === 'object' && (
        <>
          <Alignment editor={editor} inMenu />
          {item(
            'Group',
            () => editor.action('Group'),
            <Group />,
            parts.length < 2,
            'Move parts together',
          )}
          {item('Ungroup', () => editor.action('Ungroup'), <Ungroup />, !parts.some((p) => p.group))}
          {item(
            'Union',
            () => editor.action('Union'),
            <Combine />,
            parts.length < 2 || parts.some((p) => p.negative),
            'Fuse solids into one mesh',
          )}
          <Separator />
          {item('Duplicate', () => editor.action('Duplicate'), <Copy />)}
          {item('Delete', () => editor.action('Delete'), <Trash2 />)}
        </>
      )}
      {menu.type === 'export' && (
        <>
          <strong>Export visible solids</strong>
          {(Object.keys(formats) as Format[]).map((format) =>
            item(
              format.toUpperCase(),
              async () => {
                try {
                  await exportModel(project, format)
                } catch (e) {
                  editor.notify(`Export failed: ${e instanceof Error ? e.message : String(e)}`)
                }
              },
              null,
              false,
              formats[format],
            ),
          )}
        </>
      )}
      {menu.type === 'view' &&
        (Object.keys(views) as View[]).map((name) => item(name, () => viewport?.view(name)))}
      {menu.type === 'theme' && (
        <>
          <strong>Theme</strong>
          {themes.map((theme) => {
            const checked = editor.state.theme === theme
            return (
              <button
                key={theme}
                role="menuitemradio"
                aria-checked={checked}
                onClick={() => {
                  editor.update({ theme, menu: undefined })
                  remember('formwork.theme', theme, 'Theme')
                }}
              >
                {checked ? <Check /> : <span />}
                {theme[0].toUpperCase() + theme.slice(1)}
              </button>
            )
          })}
          <Separator />
          <strong>Style</strong>
          {styles.map((style) => {
            const checked = editor.state.style === style
            return (
              <button
                key={style}
                role="menuitemradio"
                aria-checked={checked}
                onClick={() => {
                  editor.update({ style, menu: undefined })
                  remember('formwork.style', style, 'Style')
                }}
              >
                {checked ? <Check /> : <span />}
                {style[0].toUpperCase() + style.slice(1)}
              </button>
            )
          })}
        </>
      )}
      {menu.type === 'grid' && (
        <>
          {toggle('Grid', 'grid')}
          {toggle('Origin planes', 'planes')}
          {toggle('Negative outlines', 'negativeOutlines')}
          <Separator />
          {[0.5, 1, 5, 10].map((n) =>
            item(`Snap to ${n} mm`, () => editor.update({ snap: n }), snap === n ? <Check /> : <span />),
          )}
        </>
      )}
    </div>
  )
}

export function ConfirmChange({
  title,
  action,
  projectName,
  cancel,
  confirm,
}: {
  title: string
  action: 'Replace' | 'Import'
  projectName: string
  cancel: () => void
  confirm: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="confirm-change"
      aria-labelledby="change-title"
      aria-describedby="change-description"
      onCancel={cancel}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <h2 id="change-title">{title}?</h2>
      <p id="change-description">
        {action === 'Import'
          ? `This adds objects to "${projectName}". You can undo the import.`
          : `This will replace "${projectName}". Cancel to save your work first.`}
      </p>
      <div>
        <button className="save" onClick={cancel}>
          Cancel
        </button>
        <button className="primary" onClick={confirm}>
          {action}
        </button>
      </div>
    </dialog>
  )
}

export function Help({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="section-title">
        <h2>Using Formwork</h2>
        <button title="Close help" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        Choose a shape and drag on the grid. Hold Shift to keep X, Y and Z the same size. Click once
        for a 20 mm shape. Set its height in Size, or use Scale.
      </p>
      <p>
        Choose Text, click a surface and type. Press Enter to apply. Change the font, style,
        size and thickness in Properties. Text rotation turns the alignment and offsets with the letters.
      </p>
      <p>
        Turn on Negative beside the shapes to draw cuts, or switch a part to Negative in Properties.
        Drag its dashed outline to move it. Turn off Negative outlines in Grid settings to keep the cut
        without the outline. Hide the negative in Objects to turn off the cut. Save keeps negatives
        editable; export includes only the cut solids.
      </p>
      <p>
        Drag an object along the grid. In Move, Rotate, or Scale, drag an axis handle to work in one
        direction. Position is the center of the selection.
      </p>
      <p>
        Choose Vertex to drag a point. Choose Face, click a surface, then pick a color. Object color
        replaces all face colors.
      </p>
      <p>
        Shift-click the fixed object last. In Properties or the right-click menu, align the low edge
        (Min), center, or high edge (Max) on X, Y, or Z. Groups move as one. With two objects selected,
        use Match size to copy one dimension or all three without moving the center.
      </p>
      <p>
        Shift-click objects, then right-click to group or fuse them. Union removes internal surfaces
        where solids overlap. Undo reverses a union.
      </p>
      <dl>
        {[
          ['Drag empty space', 'Orbit'],
          ['Space + drag / middle drag', 'Pan'],
          ['Scroll', 'Zoom at pointer'],
          ['Alt / Option', 'Temporarily disable snap'],
          ['V / M / R / S', 'Select / Move / Rotate / Scale'],
          ['E / P / H', 'Vertex / Face / Pan'],
          ['F / Home', 'Frame selection / Reset view'],
          ['Arrows / Page Up or Down', 'Nudge on X, Y / Z'],
          ['Ctrl or Cmd + A / D', 'Select all / Duplicate'],
          ['Ctrl or Cmd + Z / Shift + Z', 'Undo / Redo'],
          ['Ctrl or Cmd + S / O', 'Save / Open project'],
          ['Esc', 'Cancel drag or tool'],
        ].map(([key, action]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <p>
        STL and OBJ use millimetres and Z up. GLB uses metres and Y up. Check edited meshes in your
        slicer before printing.
      </p>
    </dialog>
  )
}
