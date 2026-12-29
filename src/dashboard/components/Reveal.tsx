import type { CSSProperties } from 'react'
import './Reveal.css'

/** Words that rise into place one after another, each time the text changes. */
export function Reveal({ text }: { text: string }) {
  return (
    <span key={text} className="reveal">
      {text.split(' ').map((word, i) => (
        // The same word can come twice, so its place tells them apart.
        <span key={i} className="reveal__word" style={{ '--turn': i } as CSSProperties}>
          {word}{' '}
        </span>
      ))}
    </span>
  )
}
