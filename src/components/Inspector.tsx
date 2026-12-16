import { useEffect, useRef } from 'react'
import {
  Bold,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Group,
  Italic,
  Layers3,
  MoreHorizontal,
  PanelRightClose,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react'
import { Vector3 } from 'three'
import {
  axes,
  bounds,
  dimensions,
  faceColor,
  horizontal,
  round,
  vertical,
  type Axis,
  type Part,
  type Point,
  type TextShape,
} from '../model/mesh'
import { chosen, modify, move, pivot, rotate, sizeTo } from '../model/commands'
import { renderText } from '../model/text'
import { palette } from '../model/primitives'
import { tools, type Editor } from '../editor/store'
import { Alignment } from './Alignment'
import { FontPicker } from './FontPicker'

function NumberInput({
  label,
  value,
  change,
  className,
}: {
  label: string
  value: number
  change: (value: number) => void
  className?: string
}) {
  const shown = round(value)
  return (
    <input
      aria-label={label}
      className={className}
      type="number"
      step="any"
      key={shown}
      defaultValue={shown}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.currentTarget.value = String(shown)
          e.currentTarget.blur()
        }
      }}
      onBlur={(e) => {
        const n = e.target.valueAsNumber
        if (Number.isFinite(n) && n !== shown) change(n)
        e.target.value = String(shown)
      }}
    />
  )
}

function Triple({
  label,
  values,
  change,
  unit = 'mm',
}: {
  label: string
  values: Point
  change: (axis: Axis, n: number) => void
  unit?: string
}) {
  return (
    <div className="field">
      <div className="label">
        {label}
        <span>{unit}</span>
      </div>
      <div className="triple">
        {dimensions.map((i) => (
          <label key={i}>
            <b>{axes[i]}</b>
            <NumberInput label={`${label} ${axes[i]}`} value={values[i]} change={(n) => change(i, n)} />
          </label>
        ))}
      </div>
    </div>
  )
}
function TextProperties({ editor, text }: { editor: Editor; text: TextShape }) {
  const angle = text.rotation ?? 0
  function turn(degrees: number) {
    editor.commit(rotate(editor.edit, undefined, degrees))
  }
  function change(patch: Partial<TextShape>) {
    try {
      editor.commit(modify(editor.edit, (p) => (p.text ? renderText(p, { ...p.text, ...patch }) : p)))
    } catch (error) {
      editor.notify(error instanceof Error ? error.message : String(error))
    }
  }
  function number(label: string, key: 'fontSize' | 'thickness' | 'offsetX' | 'offsetY') {
    return (
      <label className="field">
        <span className="label">
          {label}
          <span>mm</span>
        </span>
        <NumberInput
          label={label}
          className="name"
          value={text[key]}
          change={(n) => change({ [key]: n })}
        />
      </label>
    )
  }
  return (
    <>
      <div className="field">
        <label className="label" htmlFor="text-value">
          Text
        </label>
        <input
          id="text-value"
          className="name"
          key={text.value}
          defaultValue={text.value}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.currentTarget.value = text.value
              e.currentTarget.blur()
            }
          }}
          onBlur={(e) => {
            if (e.target.value !== text.value) change({ value: e.target.value })
            e.target.value = text.value
          }}
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="font-face">Font</label>
        <div className="text-controls">
          <FontPicker value={text.font ?? 'Helvetiker'} change={(font) => change({ font })} />
          <button title="Bold" aria-pressed={!!text.bold} onClick={() => change({ bold: !text.bold })}>
            <Bold size={16} />
          </button>
          <button title="Italic" aria-pressed={!!text.italic} onClick={() => change({ italic: !text.italic })}>
            <Italic size={16} />
          </button>
        </div>
      </div>
      <div className="text-pair">
        {number('Font size', 'fontSize')}
        {number('Thickness', 'thickness')}
      </div>
      <div className="field">
        <div className="label">Text rotation<span>degrees</span></div>
        <div className="text-controls">
          <NumberInput
            label="Text rotation"
            className="name"
            value={angle}
            change={(n) => turn(n - angle)}
          />
          <button title="Rotate text 90° counterclockwise" onClick={() => turn(90)}>
            <RotateCcw size={16} />
          </button>
          <button title="Rotate text 90° clockwise" onClick={() => turn(-90)}>
            <RotateCw size={16} />
          </button>
        </div>
      </div>
      {(['horizontal', 'vertical'] as const).map((axis) => {
        const label = axis === 'horizontal' ? 'Horizontal' : 'Vertical'
        const choices = axis === 'horizontal' ? horizontal : vertical
        return (
          <div key={axis} className="field">
            <div className="label">{label}</div>
            <div className="switch text-align" role="group" aria-label={`${label} alignment`}>
              {choices.map((choice) => (
                <button
                  key={choice}
                  aria-pressed={text[axis] === choice}
                  onClick={() => change({ [axis]: choice })}
                >
                  {choice}
                </button>
              ))}
            </div>
          </div>
        )
      })}
      <div className="text-pair">
        {number('X offset', 'offsetX')}
        {number('Y offset', 'offsetY')}
      </div>
    </>
  )
}
function ColorPicker({ editor, parts }: { editor: Editor; parts: Part[] }) {
  const {
    selection: { face },
    tool,
  } = editor.state
  const picker = useRef<HTMLInputElement>(null)
  const byFace = tool === 'Face'
  const color = face === undefined ? parts[0].color : faceColor(parts[0], face)
  const mixed = !byFace && parts.some((p) => p.color !== color)
  const disabled = byFace && face === undefined
  const choices = palette.includes(color) ? palette : [color, ...palette.slice(1)]
  return (
    <section className="color">
      <div className="section-title">
        <h2>Color</h2>
        <div className="switch">
          <button aria-pressed={!byFace} onClick={() => editor.use('Select')}>
            Object
          </button>
          <button aria-pressed={byFace} onClick={() => editor.use('Face')}>
            Face
          </button>
        </div>
      </div>
      {disabled ? (
        <p>Click a face on the model to paint it.</p>
      ) : (
        <>
          <div className="swatches">
            {choices.map((hex) => (
              <button
                key={hex}
                title={`Paint ${hex}`}
                aria-pressed={!mixed && color === hex}
                style={{ backgroundColor: hex }}
                onClick={() => editor.paint(hex)}
              >
                {!mixed && color === hex && <Check size={14} strokeWidth={3} />}
              </button>
            ))}
          </div>
          <div className="custom">
            <input
              ref={picker}
              aria-label="Custom color"
              type="color"
              value={color}
              onChange={(e) => editor.paint(e.target.value)}
            />
            <input
              key={color + mixed}
              aria-label="Hex color"
              defaultValue={mixed ? 'Mixed' : color.toUpperCase()}
              maxLength={7}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={(e) => {
                const value = e.target.value.replace(/^#/, '')
                if (/^[a-fA-F0-9]{6}$/.test(value)) {
                  if ('#' + value.toLowerCase() !== color) editor.paint('#' + value.toLowerCase())
                } else {
                  e.target.value = mixed ? 'Mixed' : color
                  if (value !== 'Mixed') editor.notify('Use six hex digits, for example #E84639.')
                }
              }}
            />
            <button title="Choose custom color" onClick={() => picker.current?.click()}>
              <ChevronDown size={14} />
            </button>
          </div>
        </>
      )}
    </section>
  )
}
export function Inspector({ editor, collapse }: { editor: Editor; collapse: () => void }) {
  const { project, selection, tool } = editor.state,
    parts = chosen(editor.edit),
    solids = parts.filter((p) => !p.negative),
    first = parts[0]
  const vertex = selection.vertex !== undefined,
    active = useRef<HTMLDivElement>(null)
  const ids = selection.ids
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [ids])
  function context(p: Part, x: number, y: number) {
    editor.use('Select')
    if (!ids.includes(p.id)) editor.select(p)
    editor.update({ menu: { type: 'object', x, y } })
  }
  function toggle(p: Part) {
    const affected = (other: Part) => other === p || (!!p.group && other.group === p.group)
    const next = {
      ...project,
      parts: project.parts.map((item) => (affected(item) ? { ...item, hidden: !p.hidden } : item)),
    }
    const removed = new Set(parts.filter(affected).map((item) => item.id))
    editor.commit({ project: next, selection: { ids: ids.filter((id) => !removed.has(id)) } })
  }
  const position = pivot(editor.edit).toArray(),
    size = bounds(parts).size.toArray()
  return (
    <aside>
      <div className="section-title scene-title">
        <h2>
          <Layers3 /> Objects <small>{project.parts.length}</small>
        </h2>
        <button title="Hide inspector" onClick={collapse}>
          <PanelRightClose />
        </button>
      </div>
      <div className="objects">
        {!project.parts.length && <p>Choose a shape above the grid and drag to draw it.</p>}
        {project.parts.map((p) => (
          <div
            key={p.id}
            ref={p.id === ids.at(-1) ? active : undefined}
            className={
              'row' + (ids.includes(p.id) ? ' selected' : '') + (p.hidden ? ' hidden-part' : '')
            }
            onContextMenu={(e) => {
              e.preventDefault()
              if (!p.hidden) context(p, e.clientX, e.clientY)
            }}
          >
            <button
              className="part"
              disabled={p.hidden}
              onClick={(e) => {
                if (
                  !tools.some((t) => t === tool) ||
                  tool === 'Pan' ||
                  ((tool === 'Face' || tool === 'Vertex') && e.shiftKey)
                )
                  editor.use('Select')
                editor.select(p, e.shiftKey || e.metaKey || e.ctrlKey)
              }}
            >
              {p.negative ? (
                <i className="negative" role="img" aria-label="Negative" title="Negative" />
              ) : (
                <i style={{ backgroundColor: p.color }} />
              )}
              {p.group && <Group size={14} />}
              <span>{p.name}</span>
            </button>
            <button
              className="more"
              disabled={p.hidden}
              title="Object menu"
              data-trigger
              onClick={(e) => context(p, e.clientX, e.clientY)}
            >
              <MoreHorizontal />
            </button>
            <button title={`${p.hidden ? 'Show' : 'Hide'} ${p.name}`} onClick={() => toggle(p)}>
              {p.hidden ? <EyeOff /> : <Eye />}
            </button>
          </div>
        ))}
      </div>
      <div className="details">
        <section>
          <div className="section-title">
            <h2>Properties</h2>
            {first && tool !== 'Face' && tool !== 'Vertex' && (
              <div className="actions">
                <button title="Duplicate" onClick={() => editor.action('Duplicate')}>
                  <Copy />
                </button>
                <button title="Delete" onClick={() => editor.action('Delete')}>
                  <Trash2 />
                </button>
              </div>
            )}
          </div>
          {!first ? (
            <p>Select an object to change its size, position, or color.</p>
          ) : (
            <>
              {parts.length === 1 && first.text && (
                <label className="label" htmlFor="object-name">Object name</label>
              )}
              {parts.length === 1 ? (
                <input
                  id="object-name"
                  aria-label="Object name"
                  className="name"
                  key={first.id + first.name}
                  defaultValue={first.name}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const name = e.target.value.trim()
                    if (name && name !== first.name)
                      editor.commit(modify(editor.edit, (p) => ({ ...p, name })))
                    else e.target.value = first.name
                  }}
                />
              ) : (
                <button
                  className="combine"
                  data-trigger
                  onClick={(e) => context(first, e.clientX, e.clientY)}
                >
                  {parts.length} objects selected <ChevronDown size={15} />
                </button>
              )}
              {tool !== 'Face' && tool !== 'Vertex' && (
                <div className="switch operation" role="group" aria-label="Shape type">
                  <button
                    aria-pressed={solids.length === parts.length}
                    onClick={() => editor.setNegative(false)}
                  >
                    Solid
                  </button>
                  <button
                    aria-pressed={!solids.length}
                    title="Cut through overlapping solids"
                    onClick={() => editor.setNegative(true)}
                  >
                    Negative
                  </button>
                </div>
              )}
              <Alignment editor={editor} />
              {parts.length === 1 && first.text && tool !== 'Vertex' && tool !== 'Face' && (
                <TextProperties key={first.id} editor={editor} text={first.text} />
              )}
              {tool === 'Vertex' && first.text && <p>Moving a vertex turns text into a mesh.</p>}
              {tool === 'Vertex' && !vertex ? (
                <p>Pick a vertex, then drag it or use its axis handles.</p>
              ) : (
                <>
                  <Triple
                    label={vertex ? 'Vertex position' : 'Position'}
                    values={position}
                    change={(i, n) =>
                      editor.commit(move(editor.edit, new Vector3().setComponent(i, n - position[i])))
                    }
                  />
                  {!vertex && (
                    <Triple
                      label="Size"
                      values={size}
                      change={(i, n) => {
                        if (n <= 0) return editor.notify('Size must be greater than zero.')
                        const next: Point = [...size]
                        next[i] = n
                        editor.commit(sizeTo(editor.edit, next))
                      }}
                    />
                  )}
                  {tool === 'Rotate' && (
                    <Triple
                      label="Rotate by"
                      unit="degrees"
                      values={[0, 0, 0]}
                      change={(i, n) => editor.commit(rotate(editor.edit, i, n))}
                    />
                  )}
                </>
              )}
            </>
          )}
        </section>
        {!!solids.length && <ColorPicker editor={editor} parts={solids} />}
      </div>
    </aside>
  )
}
