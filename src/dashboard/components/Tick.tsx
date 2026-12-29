import type { ComponentProps } from 'react'
import './Tick.css'

type TickProps = Omit<ComponentProps<'input'>, 'type' | 'onChange' | 'className'> & { label: string; note?: string; onChange: (on: boolean) => void }

/** Checkbox. Its tick is drawn as it is turned on. */
export function Tick({ label, note, onChange, ...props }: TickProps) {
  return (
    <label className={props.checked ? 'tick tick--on' : 'tick'}>
      <span className="tick__place">
        <input {...props} type="checkbox" className="tick__box" onChange={(event) => onChange(event.target.checked)} />
        <svg className="tick__mark" viewBox="0 0 24 24" aria-hidden="true">
          <path className="tick__line" d="M5.5 12.5l4.2 4.2 8.8-9.2" pathLength={1} />
        </svg>
      </span>
      <span className="tick__text">
        {label}
        {note && <span className="tick__note">{note}</span>}
      </span>
    </label>
  )
}
