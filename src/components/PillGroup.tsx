import type { TablerIcon } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import './PillGroup.css'

type PillGroupProps<T extends string> = {
  /** Name of the group, for screen readers. */
  label: string
  options: { id: T; label: string; icon: TablerIcon }[]
  /** Null when none of the options describes the current state. */
  activeId: T | null
  onPick: (id: T) => void
  /** Prefix for each button's test id. */
  testId: string
  /** Other buttons to carry in the same pill, set apart from the options. */
  children?: ReactNode
}

/** Floating white pill of buttons, one of which can be on. */
export function PillGroup<T extends string>({ label, options, activeId, onPick, testId, children }: PillGroupProps<T>) {
  return (
    <div className={children ? 'pill-group pill-group--joined' : 'pill-group'}>
      <div className="pill-group__options" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={option.id === activeId ? 'pill-group__option pill-group__option--selected' : 'pill-group__option'}
            aria-label={option.label}
            aria-pressed={option.id === activeId}
            data-testid={`${testId}-${option.id}-button`}
            onClick={() => onPick(option.id)}
          >
            <option.icon className="pill-group__icon" stroke={1.75} aria-hidden="true" />
            <span className="pill-group__label" aria-hidden="true">
              <span className="pill-group__text">{option.label}</span>
            </span>
            <span className="pill-group__tip" aria-hidden="true">
              {option.label}
            </span>
          </button>
        ))}
      </div>
      {children && <div className="pill-group__extra">{children}</div>}
    </div>
  )
}
