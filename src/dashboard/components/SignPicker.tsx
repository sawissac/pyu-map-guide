import { useId, useLayoutEffect, useRef, useState } from 'react'
import { SignIcon } from '../../components/SignIcon'
import type { LandmarkUse } from '../../data/campus'
import { iconFor, SIGN_GROUPS, SIGNS } from '../../lib/landmarkIcons'
import { Field } from './Field'
import './SignPicker.css'

type SignPickerProps = {
  /** Name of the chosen icon. Null shows the code, or the icon of the use without one. */
  value: string | null
  use: LandmarkUse
  /** The main code. Empty when the building has none, and then only an icon can be shown. */
  code: string
  onChange: (icon: string | null) => void
  testId: string
}

/** What stands for a building on the map: its code, or one of a set of icons. */
export function SignPicker({ value, use, code, onChange, testId }: SignPickerProps) {
  const name = useId()
  const lettered = value === null && code !== ''
  const sign = { icon: value, use }
  const shown = SIGNS.find((s) => s.icon === iconFor(sign))
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase()
  /** A group is found by its own name as well, with all that is in it. */
  const groups = SIGN_GROUPS.map(({ label, signs }) => ({ label, signs: label.toLowerCase().includes(words) ? signs : signs.filter((s) => s.label.toLowerCase().includes(words)) })).filter(({ signs }) => signs.length > 0)
  const list = useRef<HTMLDivElement>(null)
  // The chosen one can be far down. Only the list moves for it, not the form around it.
  useLayoutEffect(() => {
    const box = list.current
    const chosen = box?.querySelector('input:checked')
    if (box && chosen) box.scrollTop += chosen.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2
  }, [lettered])
  return (
    <fieldset className="sign-picker" data-testid={`${testId}-content`}>
      <legend className="sign-picker__label">Shown on the map as</legend>
      <div className="sign-picker__kinds">
        <button type="button" className={lettered ? 'sign-picker__kind sign-picker__kind--selected' : 'sign-picker__kind'} aria-pressed={lettered} disabled={!code} data-testid={`${testId}-code-button`} onClick={() => onChange(null)}>
          <span className="sign-picker__sample">{code || 'AB'}</span>
          Code
        </button>
        <button type="button" className={lettered ? 'sign-picker__kind' : 'sign-picker__kind sign-picker__kind--selected'} aria-pressed={!lettered} data-testid={`${testId}-icon-button`} onClick={() => lettered && onChange(use)}>
          <span className="sign-picker__sample">
            <SignIcon of={sign} className="sign-picker__icon" stroke={1.9} />
          </span>
          Icon
        </button>
      </div>
      {!lettered && (
        <>
          <Field
            label="Find an icon"
            value={query}
            onChange={setQuery}
            clearable
            placeholder="Such as pizza or sport"
            inputMode="search"
            autoComplete="off"
            data-testid={`${testId}-search-input`}
            // It is part of the building's form, which this would save.
            onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
          />
          {groups.length === 0 ? (
            <p className="sign-picker__hint" role="status" data-testid={`${testId}-empty-message`}>
              No icon matches “{query.trim()}”.
            </p>
          ) : (
            <div ref={list} className="sign-picker__list" role="radiogroup" aria-label="Icon" data-testid={`${testId}-list`}>
              {groups.map(({ label: group, signs }) => (
                <div key={group} className="sign-picker__group" role="group" aria-label={group}>
                  <p className="sign-picker__title" aria-hidden="true">
                    {group}
                  </p>
                  <div className="sign-picker__signs">
                    {signs.map(({ id, label, icon: Sign }) => (
                      <span key={id} className={id === shown?.id ? 'sign-picker__sign sign-picker__sign--selected' : 'sign-picker__sign'} title={label}>
                        <input type="radio" className="sign-picker__input" name={name} aria-label={label} checked={id === shown?.id} data-testid={`${testId}-item-${id}`} onChange={() => onChange(id)} />
                        <Sign className="sign-picker__icon" stroke={1.75} aria-hidden="true" />
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {!code && <p className="sign-picker__hint">Give the building a code to show that instead.</p>}
    </fieldset>
  )
}
