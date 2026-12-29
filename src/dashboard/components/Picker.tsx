import { IconCheck, IconChevronDown } from '@tabler/icons-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import './Picker.css'

export type Choice = { id: string; label: string; note?: string }

type PickerProps = {
  label: string
  choices: Choice[]
  /** Null while nothing is chosen. */
  value: string | null
  onPick: (id: string) => void
  /** Shown while nothing is chosen. */
  placeholder?: string
  testId: string
}

/** One choice out of a list. The button grows into the list, and shrinks back to what was picked. */
export function Picker({ label, choices, value, onPick, placeholder = 'Choose', testId }: PickerProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const chosen = choices.find((c) => c.id === value)

  useEffect(() => {
    if (!open) return
    const options = list.current?.querySelectorAll<HTMLElement>('[role=option]')
    const start = [...(options ?? [])].find((o) => o.getAttribute('aria-selected') === 'true') ?? options?.[0]
    start?.focus({ preventScroll: true })
    // Within the list first, then the list within the panel.
    if (list.current && start) list.current.scrollTop = start.offsetTop - list.current.clientHeight / 2
    list.current?.scrollIntoView({ block: 'nearest' })
    const onPress = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPress)
    return () => document.removeEventListener('pointerdown', onPress)
  }, [open])

  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
    }
    if (event.key === 'Tab') setOpen(false)
    const options = [...(list.current?.querySelectorAll<HTMLElement>('[role=option]') ?? [])]
    const here = options.indexOf(document.activeElement as HTMLElement)
    const goal = { ArrowDown: here + 1, ArrowUp: here - 1, Home: 0, End: options.length - 1 }[event.key]
    if (goal === undefined) return
    event.preventDefault()
    options[Math.min(options.length - 1, Math.max(0, goal))]?.focus()
  }

  return (
    <div ref={root} className={open ? 'picker picker--open' : 'picker'} onKeyDown={onKeyDown}>
      <span id={`${id}-label`} className="picker__label">
        {label}
      </span>
      <button
        ref={button}
        type="button"
        id={`${id}-button`}
        className="picker__button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-button`}
        data-testid={`${testId}-trigger`}
        onClick={() => setOpen((was) => !was)}
      >
        <span key={chosen?.id ?? ''} className={chosen ? 'picker__value' : 'picker__value picker__value--empty'}>
          {chosen?.label ?? placeholder}
        </span>
        <IconChevronDown className="picker__arrow" stroke={2} aria-hidden="true" />
      </button>
      {open && (
        <div ref={list} className="picker__list" role="listbox" aria-labelledby={`${id}-label`} data-testid={`${testId}-content`}>
          {choices.map((choice, i) => (
            <button
              key={choice.id}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={choice.id === value}
              className={choice.id === value ? 'picker__option picker__option--selected' : 'picker__option'}
              style={{ '--turn': Math.min(i, 8) } as CSSProperties}
              data-testid={`${testId}-item-${choice.id}`}
              onClick={() => {
                onPick(choice.id)
                close()
              }}
            >
              <span className="picker__text">
                {choice.label}
                {choice.note && <span className="picker__note">{choice.note}</span>}
              </span>
              {choice.id === value && <IconCheck className="picker__tick" stroke={2.25} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
