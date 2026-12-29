import type { ComponentProps } from 'react'
import './CodeGroup.css'

type CodeGroupProps = ComponentProps<'span'> & {
  /** Every code the building goes by, main one first. */
  codes: string[]
  /** The most circles to draw. When there are more codes, the last circle says how many are left. */
  most?: number
}

/** The codes of a building with more than one, as a row of circles that overlap, like a group of avatars. */
export function CodeGroup({ codes, most = 3, className, ...props }: CodeGroupProps) {
  const shown = codes.length > most ? codes.slice(0, most - 1) : codes
  const circles = shown.length < codes.length ? [...shown, `+${codes.length - shown.length}`] : shown
  return (
    <span {...props} className={['code-group', className].filter(Boolean).join(' ')}>
      {circles.map((text) => (
        <span key={text} className="code-group__code">
          {text}
        </span>
      ))}
    </span>
  )
}
