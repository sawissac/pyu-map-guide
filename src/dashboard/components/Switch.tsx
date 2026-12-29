import type { ComponentProps } from 'react'
import './Switch.css'

type SwitchProps = Omit<ComponentProps<'button'>, 'type' | 'role' | 'onChange' | 'onClick' | 'className' | 'children'> & {
  /** What it turns on. Read out, not shown. */
  label: string
  on: boolean
  /** While it is being saved. It then takes no presses. */
  busy?: boolean
  onChange: (on: boolean) => void
}

/** Turns one thing on or off right away, unlike a Tick, which waits for its form to be saved. */
export function Switch({ label, on, busy = false, onChange, ...props }: SwitchProps) {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      className={['switch', on && 'switch--on', busy && 'switch--busy'].filter(Boolean).join(' ')}
      aria-checked={on}
      aria-label={label}
      aria-busy={busy}
      title={label}
      onClick={() => {
        if (!busy) onChange(!on)
      }}
    >
      <span className="switch__track">
        <span className="switch__knob" />
      </span>
    </button>
  )
}
