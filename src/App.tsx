import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  ChevronDown,
  CircleHelp,
  Download,
  House,
  Monitor,
  Moon,
  Mouse,
  Redo2,
  Save,
  Sun,
  Undo2,
} from 'lucide-react'
import { Editor, styles, themes, tools, openMenu } from './editor/store'
import { keyboard } from './editor/keyboard'
import { pocketRocket } from './model/example'
import { selected } from './model/commands'
import type { Project } from './model/mesh'
import { download, parseProject } from './io/files'
import { importModel } from './io/import'
import { attach, type Viewport } from './viewport/gestures'
import { Inspector } from './components/Inspector'
import { Toolbar } from './components/Toolbar'
import { ConfirmChange, Help, Menus } from './components/Menus'
import { Separator } from './components/ui/separator'

const hints = {
  Select: 'Shift-click to select more',
  Move: 'Drag an axis to move',
  Rotate: 'Drag an axis to rotate',
  Scale: 'Drag an axis to resize',
  Vertex: 'Drag a vertex or its axis handles',
  Face: 'Click a face, then choose a color',
  Pan: 'Drag to pan',
}
type ProjectChange = {
  project: Project
  title: string
  action: 'Replace' | 'Import'
  apply: () => void
}

export default function App() {
  const [editor] = useState(() =>
    new Editor(
      pocketRocket.create(),
      themes.find((mode) => mode === document.documentElement.dataset.themeMode),
      styles.find((style) => style === document.documentElement.dataset.style),
    ),
  )
  const {
    project,
    selection,
    tool,
    theme,
    style,
    menu,
    drawNegative,
    cutError,
    message,
    help,
    busy,
    viewError: error,
  } = useSyncExternalStore(editor.subscribe, editor.snapshot)
  const [collapsed, setCollapsed] = useState(() => innerWidth < 790)
  const [pending, setPending] = useState<ProjectChange>()
  const current = useRef<ReturnType<typeof attach> | null>(null)
  useLayoutEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)')
    const root = document.documentElement
    root.dataset.themeMode = theme
    const apply = () => {
      root.dataset.theme = theme === 'system' ? (system.matches ? 'dark' : 'light') : theme
      current.current?.render()
    }
    apply()
    if (theme !== 'system') return
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [theme])
  useLayoutEffect(() => {
    document.documentElement.dataset.style = style
    current.current?.render()
  }, [style])
  const viewport: Viewport = {
    view: (name) => current.current?.view(name),
    fit: () => current.current?.fit(),
    zoom: (factor) => current.current?.zoom(factor),
  }
  const base = useRef<HTMLCanvasElement>(null),
    webgl = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    compass = useRef<HTMLCanvasElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const model = useRef<HTMLInputElement>(null)
  const save = useCallback(() => {
    download(editor.state.project.name + '.formwork.json', JSON.stringify(editor.state.project))
    editor.markSaved()
  }, [editor])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!editor.hasUnsavedChanges) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [editor])
  const open = () => file.current?.click()
  function requestChange(title: string, action: ProjectChange['action'], apply: () => void) {
    const { project } = editor.state
    const replacesWork = action === 'Replace' && (project.name !== 'Untitled' || editor.hasUnsavedChanges)
    if (project.parts.length || replacesWork) setPending({ project, title, action, apply })
    else apply()
  }
  async function addModel(item: File) {
    const { project } = editor.state
    editor.update({ busy: 'Importing model...' })
    try {
      const parts = await importModel(item)
      if (editor.state.project !== project) throw new Error('The project changed. Try again.')
      requestChange(`Import "${item.name}"`, 'Import', () => {
        editor.commit(
          selected(
            { ...project, parts: [...project.parts, ...parts] },
            parts.filter((part) => !part.hidden),
          ),
        )
        editor.use('Select')
        viewport.fit()
        editor.notify(`Imported ${parts.length} ${parts.length === 1 ? 'object' : 'objects'}.`)
      })
    } catch (e) {
      editor.notify(`Import failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      editor.update({ busy: undefined })
    }
  }
  function load(next: Project, title: string) {
    requestChange(title, 'Replace', () => {
      editor.commit(selected(next, []))
      editor.markSaved()
      editor.update({ drawNegative: false })
      editor.use('Select')
      viewport.view('Home')
    })
  }
  useLayoutEffect(() => {
    let vp: ReturnType<typeof attach>
    try {
      vp = attach(
        editor,
        {
          base: base.current!,
          webgl: webgl.current!,
          overlay: overlay.current!,
          compass: compass.current!,
        },
        () => {
          setCollapsed(false)
          requestAnimationFrame(() => document.getElementById('text-value')?.focus())
        },
      )
    } catch (e) {
      editor.update({
        viewError: `The 3D view could not start. Use a WebGL 2 browser with graphics acceleration. ${e instanceof Error ? e.message : String(e)}`,
      })
      return
    }
    current.current = vp
    const remove = keyboard(editor, vp, save, open)
    const outside = (e: PointerEvent) => {
      if (
        editor.state.menu &&
        e.target instanceof Element &&
        !e.target.closest('[role="menu"],[data-trigger]')
      )
        editor.update({ menu: undefined })
    }
    window.addEventListener('pointerdown', outside, true)
    return () => {
      current.current = null
      window.removeEventListener('pointerdown', outside, true)
      remove()
      vp.destroy()
    }
  }, [editor, save])
  useEffect(() => {
    document.title = `${project.name} | Formwork`
  }, [project.name])
  const hint = tools.find((t) => t === tool)
  const ThemeIcon = { system: Monitor, light: Sun, dark: Moon }[theme]
  return (
    <>
      <header>
        <div className="brand">
          <svg viewBox="0 0 32 34" width="32" height="34" fill="currentColor" aria-hidden>
            <path d="M1 8.4 16 0l15 8.4-15 8.4zM1 11l13.8 7.8V34L1 26.2zM17.2 18.8 31 11v6.6l-13.8 7.8zM17.2 28l7.4-4.2v4.4l-7.4 4.2z" />
          </svg>
          Formwork
        </div>
        <Separator orientation="vertical" />
        <div className="project">
          <button
            data-trigger
            title="File menu"
            aria-haspopup="menu"
            aria-expanded={menu?.type === 'file'}
            onClick={(e) => openMenu(editor, 'file', e.currentTarget)}
          >
            File
            <ChevronDown size={14} />
          </button>
          <input
            aria-label="Project name"
            key={project.name}
            defaultValue={project.name}
            style={{ width: `${Math.max(7, project.name.length + 2)}ch` }}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              const name = e.target.value.trim()
              if (name && name !== project.name)
                editor.commit({ project: { ...project, name }, selection })
              else e.target.value = project.name
            }}
          />
        </div>
        <Separator orientation="vertical" />
        <button title="Undo" disabled={!editor.canUndo} onClick={() => editor.history()}>
          <Undo2 />
        </button>
        <button title="Redo" disabled={!editor.canRedo} onClick={() => editor.history(true)}>
          <Redo2 />
        </button>
        <div className="grow" />
        <button
          data-trigger
          title={`Theme: ${theme}, ${style} style`}
          aria-haspopup="menu"
          aria-expanded={menu?.type === 'theme'}
          onClick={(e) => openMenu(editor, 'theme', e.currentTarget)}
        >
          <ThemeIcon />
        </button>
        <button title="Controls and shortcuts (?)" onClick={() => editor.update({ help: true })}>
          <CircleHelp />
        </button>
        <button className="save" title="Save editable project" onClick={save}>
          <Save />
          <span>Save</span>
        </button>
        <button
          className="primary"
          title="Export"
          data-trigger
          onClick={(e) => openMenu(editor, 'export', e.currentTarget)}
        >
          <Download />
          Export
          <ChevronDown size={14} />
        </button>
        <input
          ref={model}
          type="file"
          hidden
          aria-label="Import model"
          accept=".stl,.obj,.zip,.glb,.json"
          onChange={(e) => {
            const item = e.target.files?.[0]
            e.target.value = ''
            if (item) void addModel(item)
          }}
        />
        <input
          ref={file}
          type="file"
          hidden
          accept=".json"
          onChange={async (e) => {
            const item = e.target.files?.[0]
            e.target.value = ''
            if (!item) return
            editor.update({ busy: 'Opening project...' })
            try {
              load(parseProject(await item.text()), `Open "${item.name}"`)
            } catch (err) {
              editor.notify(`Open failed: ${err instanceof Error ? err.message : String(err)}`)
            } finally {
              editor.update({ busy: undefined })
            }
          }}
        />
      </header>
      <main>
        <div className="workspace">
          <canvas className="layer" ref={base} />
          <canvas className="layer" ref={webgl} />
          <canvas className="layer" ref={overlay} aria-label="3D modeling canvas" tabIndex={0} />
          <Toolbar
            editor={editor}
            viewport={viewport}
            collapsed={collapsed}
            toggle={() => setCollapsed(false)}
          />
          <div className="compass">
            <canvas ref={compass} aria-label="View axes" />
            <div>
              <button title="Reset view (Home)" onClick={() => viewport?.view('Home')}>
                <House size={16} />
              </button>
              <button
                data-trigger
                title="Standard views"
                onClick={(e) => openMenu(editor, 'view', e.currentTarget)}
              >
                View
                <ChevronDown size={13} />
              </button>
            </div>
          </div>
          {(error || busy || message || cutError || !hint) && (
            <div role="status" className="notice floating">
              {error ||
                busy ||
                message ||
                cutError ||
                (tool === 'Text'
                  ? 'Click a surface to place text. Drag to orbit.'
                  : `Drag to draw a ${drawNegative ? 'negative ' : ''}${tool.toLowerCase()}. Hold Shift for equal dimensions or Alt to skip snapping.`)}
            </div>
          )}
        </div>
        {!collapsed && <Inspector editor={editor} collapse={() => setCollapsed(true)} />}
      </main>
      <footer>
        <Mouse size={15} />
        <span>Drag to orbit</span>
        <span>Space + drag to pan</span>
        <span>Scroll to zoom</span>
        <Separator orientation="vertical" />
        <span>{hint ? hints[hint] : tool === 'Text' ? 'Click a surface' : 'Drag from the grid or a vertex'}</span>
        <div className="grow" />
        <span>Alt / Option for free movement</span>
      </footer>
      <Menus
        editor={editor}
        viewport={viewport}
        load={load}
        save={save}
        open={open}
        importModel={() => model.current?.click()}
      />
      {help && <Help close={() => editor.update({ help: false })} />}
      {pending && (
        <ConfirmChange
          title={pending.title}
          action={pending.action}
          projectName={pending.project.name}
          cancel={() => setPending(undefined)}
          confirm={() => {
            setPending(undefined)
            if (editor.state.project !== pending.project)
              return editor.notify('The project changed. Try again.')
            pending.apply()
          }}
        />
      )}
    </>
  )
}
