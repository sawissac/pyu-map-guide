import { IconCheck, IconChevronDown, IconSearch } from '@tabler/icons-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import './Picker.css'

export type Choice = {
  id: string
  label: string
  note?: string
  /** More words to find it by, which the list does not show. */
  also?: string
}

type PickerProps = {
  label: string
  choices: Choice[]
  /** Null while nothing is chosen. */
  value: string | null
  onPick: (id: string) => void
  /** Shown while nothing is chosen. */
  placeholder?: string
  /** Shown in the search field above the list while it is empty. */
  search?: string
  testId: string
}

/** Choices with these words in them, best first: a name that starts with them, a note that does, a name with them inside. */
function matching(choices: Choice[], query: string): Choice[] {
  const words = query.trim().toLowerCase()
  if (!words) return choices
  const rank = ({ label, note = '', also = '' }: Choice) =>
    [label.toLowerCase().startsWith(words), note.toLowerCase().startsWith(words), label.toLowerCase().includes(words), `${note} ${also}`.toLowerCase().includes(words)].indexOf(true)
  return choices
    .map((choice) => ({ choice, at: rank(choice) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ choice }) => choice)
}

/** One choice out of a list that can be searched. The button grows into the list, and shrinks back to what was picked. */
export function Picker({ label, choices, value, onPick, placeholder = 'Choose', search = 'Search', testId }: PickerProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const chosen = choices.find((c) => c.id === value)
  const found = matching(choices, query)

  useEffect(() => {
    if (!open) return
    const options = list.current?.querySelectorAll<HTMLElement>('[role=option]')
    const start = [...(options ?? [])].find((o) => o.getAttribute('aria-selected') === 'true') ?? options?.[0]
    // On a phone the keyboard would cover the list, so there the field waits to be pressed.
    const typing = field.current && window.matchMedia('(hover: hover)').matches
    ;(typing ? field.current : start)?.focus({ preventScroll: true })
    // Within the list first, then the list within the panel.
    if (list.current && start) list.current.scrollTop = start.offsetTop - list.current.clientHeight / 2
    sheet.current?.scrollIntoView({ block: 'nearest' })
    const onPress = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPress)
    return () => document.removeEventListener('pointerdown', onPress)
  }, [open])

  const pick = (choice: Choice) => {
    onPick(choice.id)
    close()
  }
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
    const typing = event.target === field.current
    if (typing && event.key === 'Enter') {
      // It would send the form around it.
      event.preventDefault()
      if (query.trim() && found.length > 0) pick(found[0])
      return
    }
    // In the field these move through the text.
    if (typing && (event.key === 'Home' || event.key === 'End')) return
    const options = [...(list.current?.querySelectorAll<HTMLElement>('[role=option]') ?? [])]
    const here = options.indexOf(document.activeElement as HTMLElement)
    const goal = { ArrowDown: here + 1, ArrowUp: here - 1, Home: 0, End: options.length - 1 }[event.key]
    if (goal === undefined) return
    event.preventDefault()
    if (goal < 0 && field.current) return field.current.focus()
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
        onClick={() => {
          setQuery('')
          setOpen((was) => !was)
        }}
      >
        <span key={chosen?.id ?? ''} className={chosen ? 'picker__value' : 'picker__value picker__value--empty'}>
          {chosen?.label ?? placeholder}
        </span>
        <IconChevronDown className="picker__arrow" stroke={2} aria-hidden="true" />
      </button>
      {open && (
        <div ref={sheet} className="picker__sheet">
          <div className="picker__search">
            <IconSearch className="picker__lens" stroke={2} aria-hidden="true" />
            <input
              ref={field}
              type="text"
              inputMode="search"
              enterKeyHint="done"
              className="picker__field"
              aria-label={`Search: ${label}`}
              aria-controls={`${id}-list`}
              placeholder={search}
              autoComplete="off"
              spellCheck={false}
              value={query}
              data-testid={`${testId}-search-input`}
              onChange={(event) => {
                setQuery(event.target.value)
                if (list.current) list.current.scrollTop = 0
              }}
            />
          </div>
          <div ref={list} id={`${id}-list`} className="picker__list" role="listbox" aria-labelledby={`${id}-label`} data-testid={`${testId}-content`}>
            {found.map((choice, i) => (
              <button
                key={choice.id}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={choice.id === value}
                className={choice.id === value ? 'picker__option picker__option--selected' : 'picker__option'}
                style={{ '--turn': Math.min(i, 8) } as CSSProperties}
                data-testid={`${testId}-item-${choice.id}`}
                onClick={() => pick(choice)}
              >
                <span className="picker__text">
                  {choice.label}
                  {choice.note && <span className="picker__note">{choice.note}</span>}
                </span>
                {choice.id === value && <IconCheck className="picker__tick" stroke={2.25} aria-hidden="true" />}
              </button>
            ))}
          </div>
          {query.trim() && found.length === 0 && (
            <p className="picker__none" role="status" data-testid={`${testId}-empty-message`}>
              Nothing matches “{query.trim()}”.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
