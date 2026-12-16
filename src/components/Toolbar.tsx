import {
  BoxSelect,
  ChevronDown,
  Grid3x3,
  Hand,
  Magnet,
  Minus,
  MousePointer2,
  Move3d,
  PanelRightOpen,
  Pentagon,
  Plus,
  Rotate3d,
  Scaling,
  Scan,
} from 'lucide-react'
import { primitives, type Primitive } from '../model/mesh'
import { tools, shortcuts, openMenu, type Editor } from '../editor/store'
import type { Viewport } from '../viewport/gestures'
import { Separator } from './ui/separator'

export function ShapeIcon({ kind }: { kind: Primitive | 'Text' }) {
  const light = 'var(--cp-surface)',
    shade = 'var(--cp-border-strong)',
    mid = 'var(--cp-border)'
  const paths = {
    Box: (
      <>
        <path fill={mid} d="M4 9l12-6 12 6v14l-12 6-12-6Z" />
        <path fill={shade} d="M16 15l12-6v14l-12 6Z" />
        <path fill={light} d="M4 9l12-6 12 6-12 6Z" />
      </>
    ),
    Sphere: (
      <>
        <circle fill={mid} cx="16" cy="16" r="12" />
        <path fill={shade} stroke="none" d="M6 22Q27 24 21 5A11.8 11.8 0 0 1 6 22" />
        <ellipse cx="12" cy="11" rx="4" ry="3" stroke="none" fill={light} />
      </>
    ),
    Cylinder: (
      <>
        <path fill={mid} d="M5 9v14a11 5 0 0 0 22 0V9Z" />
        <path fill={shade} stroke="none" d="M19 10h7.5v13q0 3-7.5 4.3Z" />
        <ellipse cx="16" cy="9" rx="11" ry="5" fill={light} />
      </>
    ),
    Cone: (
      <>
        <path fill={mid} d="M16 3L4 23a12 5 0 0 0 24 0Z" />
        <path stroke="none" fill={shade} d="M16 4l11.4 19q-1 4-8 4.4Z" />
      </>
    ),
    Pyramid: (
      <>
        <path fill={mid} d="M3 22 16 3l13 19-13 7Z" />
        <path fill={shade} d="M16 3v26l13-7Z" />
      </>
    ),
    Wedge: (
      <>
        <path fill={mid} d="M3 21V6l13 6 13 10-13 6Z" />
        <path fill={light} d="M3 6l12-4 14 20-13 6Z" />
        <path fill={shade} d="M3 6v15l13 7Z" />
      </>
    ),
    Torus: (
      <>
        <path fill={shade} d="M2 15v3a14 8 0 0 0 28 0v-3Z" />
        <path
          fill={mid}
          fillRule="evenodd"
          d="M2 15a14 8 0 1 0 28 0 14 8 0 1 0-28 0M10 15a6 3 0 1 0 12 0 6 3 0 1 0-12 0"
        />
      </>
    ),
    Text: (
      <>
        <path fill={shade} d="M5 5h20l3 3v6h-7v14h-6l-3-3V14H8l-3-3Z" />
        <path fill={light} d="M5 5h20v6h-7v14h-6V11H5Z" />
        <path fill={mid} d="M18 11l3 3v14l-3-3Z" />
      </>
    ),
  }
  return (
    <svg
      viewBox="0 0 32 32"
      width="31"
      height="31"
      stroke="var(--cp-text-muted)"
      strokeWidth="1.2"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[kind]}
    </svg>
  )
}
const icons = [MousePointer2, Move3d, Rotate3d, Scaling, BoxSelect, Pentagon, Hand]
export function Toolbar({
  editor,
  viewport,
  collapsed,
  toggle,
}: {
  editor: Editor
  viewport?: Viewport
  collapsed: boolean
  toggle: () => void
}) {
  const { tool, snap, zoom, drawNegative } = editor.state
  return (
    <>
      <nav aria-label="Draw shapes" className="shapes floating">
        {([...primitives, 'Text'] as const).map((kind) => (
          <button
            key={kind}
            title={
              kind === 'Text'
                ? 'Place text on a surface'
                : `Draw ${kind.toLowerCase()} from the grid or a vertex`
            }
            aria-pressed={tool === kind}
            onClick={() => editor.use(tool === kind ? 'Select' : kind)}
          >
            <ShapeIcon kind={kind} />
            {kind}
          </button>
        ))}
        <Separator orientation="vertical" />
        <button
          className="negative-tool"
          title="Draw new shapes as negatives"
          aria-pressed={drawNegative}
          onClick={() => editor.update({ drawNegative: !drawNegative })}
        >
          <ShapeIcon kind="Box" />
          Negative
        </button>
      </nav>
      <nav className="tools floating" aria-label="Edit tools">
        {tools.map((name, i) => {
          const Icon = icons[i]
          return (
            <div key={name}>
              {(i === 4 || i === 6) && <Separator />}
              <button
                title={`${name} (${shortcuts[i]})`}
                aria-pressed={tool === name}
                onClick={() => editor.use(name)}
              >
                <Icon size={21} />
                {name}
              </button>
            </div>
          )
        })}
      </nav>
      <div className="settings floating">
        <button
          title="Toggle snapping"
          aria-pressed={!!snap}
          onClick={() => editor.update({ snap: snap ? 0 : 1 })}
        >
          <Magnet />
          {snap ? `${snap} mm` : 'Off'}
        </button>
        <button
          data-trigger
          title="Grid settings"
          onClick={(e) => openMenu(editor, 'grid', e.currentTarget, true)}
        >
          <Grid3x3 />
          <ChevronDown size={14} />
        </button>
      </div>
      <div className="zoom floating">
        <button title="Zoom out" onClick={() => viewport?.zoom(0.8)}>
          <Minus />
        </button>
        <button title="Reset zoom" onClick={() => viewport?.zoom(100 / zoom)}>
          {zoom}%
        </button>
        <button title="Zoom in" onClick={() => viewport?.zoom(1.25)}>
          <Plus />
        </button>
        <Separator orientation="vertical" />
        <button title="Frame selection or scene (F)" onClick={() => viewport?.fit()}>
          <Scan />
        </button>
      </div>
      {collapsed && (
        <button className="floating expand" title="Show inspector" onClick={toggle}>
          <PanelRightOpen />
        </button>
      )}
    </>
  )
}
