import type { CSSProperties } from 'react'
import './Count.css'

/** A number whose digits pop in when they change. The others stay still. */
export function Count({ value }: { value: number }) {
  const digits = value.toLocaleString('en').split('')
  return (
    <span className="count" role="img" aria-label={String(value)}>
      {digits.map((digit, i) => (
        // Counted from the right, so that 9 to 10 keeps the units in their place.
        <span key={`${digits.length - i}-${digit}`} className="count__digit" style={{ '--turn': i } as CSSProperties}>
          {digit}
        </span>
      ))}
    </span>
  )
}
