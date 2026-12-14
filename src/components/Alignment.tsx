import { ArrowLeftRight } from 'lucide-react'
import type { Editor } from '../editor/store'
import { align, alignments, alignmentUnits } from '../model/commands'
import { axes, dimensions } from '../model/mesh'

export function Alignment({ editor, inMenu = false }: { editor: Editor; inMenu?: boolean }) {
  const edit = editor.edit
  if (edit.selection.ids.length < 2) return null
  const units = alignmentUnits(edit)
  if (units.length < 2) return null
  const fixed = units[units.length - 1]
  const name = fixed.length === 1 ? fixed[0].name : `Group (${fixed.length} parts)`
  const role = inMenu ? 'menuitem' : undefined
  return (
    <div className="alignment" role="group" aria-label="Align objects">
      <div className="align-heading">
        Align to <span title={name}>{name}</span>
        {units.length === 2 && (
          <button
            title="Swap fixed object"
            role={role}
            onClick={() => editor.update({ selection: { ids: [...edit.selection.ids].reverse() } })}
          >
            <ArrowLeftRight size={15} />
          </button>
        )}
      </div>
      {dimensions.map((axis) => (
        <div className="align-row" key={axis}>
          <b>{axes[axis]}</b>
          {alignments.map((mode) => {
            const label = `Align ${axes[axis]} ${mode.toLowerCase()}`
            return (
              <button
                key={mode}
                role={role}
                aria-label={label}
                title={`${label} to ${name}`}
                onClick={() => {
                  const next = align(edit, axis, mode)
                  if (next === edit) {
                    editor.update({ menu: undefined })
                    editor.notify(`Already aligned on ${axes[axis]}`)
                  } else editor.commit(next)
                }}
              >
                {mode}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
