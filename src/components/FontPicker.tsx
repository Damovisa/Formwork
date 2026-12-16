import * as Select from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { useMemo } from 'react'
import { typefaces, type TextShape } from '../model/mesh'
import { fonts } from '../model/text'

type Typeface = TextShape['font']

// Use the same outlines as the mesh, even when the font isn't installed.
function fontPreview(name: Typeface) {
  const path = fonts[name].regular.generateShapes(name, 1200)
    .flatMap((shape) => [shape, ...shape.holes])
    .map((contour) => {
      const points = contour.getPoints(8).map(({ x, y }) => `${Math.round(x)},${Math.round(-y)}`)
      return `M${points.join(' ')}Z`
    })
    .join('')
  return (
    <Select.Item key={name} value={name} textValue={name}>
      <Select.ItemText>
        <span className="sr-only">{name}</span>
        <svg aria-hidden="true" className="font-preview" viewBox="0 -1500 11000 2000" fill="currentColor">
          <path d={path} />
        </svg>
      </Select.ItemText>
      <Select.ItemIndicator><Check size={16} /></Select.ItemIndicator>
    </Select.Item>
  )
}

export function FontPicker({ value, change }: { value: Typeface; change: (font: Typeface) => void }) {
  const options = useMemo(() => typefaces.map(fontPreview), [])
  return (
    <Select.Root
      value={value}
      onValueChange={(value) => {
        const font = typefaces.find((name) => name === value)
        if (font) change(font)
      }}
    >
      <Select.Trigger id="font-face" className="name" onKeyDown={(e) => e.stopPropagation()}>
        <Select.Value />
        <ChevronDown size={15} />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="menu floating font-menu"
          position="popper"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <Select.Viewport>{options}</Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
