import type { ReactNode } from 'react'
import './PhotoChips.css'

type PhotoChipsProps<T extends string> = {
  /** Name of the group. */
  label: string
  options: { id: T; label: string; mark?: ReactNode }[]
  activeId: T
  onPick: (id: T) => void
  /** Prefix for each button's test id. */
  testId: string
}

/** A few choices under their name, one of which is on. */
export function PhotoChips<T extends string>({ label, options, activeId, onPick, testId }: PhotoChipsProps<T>) {
  return (
    <div className="photo-chips" role="group" aria-label={label}>
      <span className="photo-chips__label" aria-hidden="true">
        {label}
      </span>
      <div className="photo-chips__options">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={option.id === activeId ? 'photo-chips__option photo-chips__option--selected' : 'photo-chips__option'}
            aria-pressed={option.id === activeId}
            data-testid={`${testId}-${option.id}-button`}
            onClick={() => onPick(option.id)}
          >
            {option.mark}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
