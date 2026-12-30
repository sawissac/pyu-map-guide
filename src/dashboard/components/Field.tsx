import { IconEye, IconEyeOff, IconX } from '@tabler/icons-react'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import './Field.css'

type FieldProps = Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'className'> & {
  label: string
  value: string
  onChange: (value: string) => void
  /** What the field is for, under it. */
  hint?: string
  problem?: string | null
  /** Counts up each time the field is refused, to shake it again. */
  fault?: number
  /** Puts a cross in the field that empties it. */
  clearable?: boolean
  /** A button beside the field, for what is typed in it. */
  beside?: ReactNode
}

/** Text field with its name above it. Text cleared by the cross dissolves, and a password can be shown. */
export function Field({ label, value, onChange, hint, problem, fault = 0, clearable = false, beside, id, ...props }: FieldProps) {
  const own = useId()
  const fieldId = id ?? own
  /** Text that was just cleared, kept for as long as it takes to dissolve. */
  const [cleared, setCleared] = useState<string | null>(null)
  const secret = props.type === 'password'
  const [shown, setShown] = useState(false)
  const testId = (props as { 'data-testid'?: string })['data-testid']
  const box = (
    // A new key starts the shake again.
    <span key={fault} className={problem && fault > 0 ? 'field__box field__box--shaking' : 'field__box'}>
      <input
        {...props}
        type={secret && shown ? 'text' : props.type}
        id={fieldId}
        className="field__input"
        value={value}
        autoFocus={props.autoFocus || (fault > 0 && Boolean(problem))}
        aria-invalid={Boolean(problem)}
        aria-describedby={problem || hint ? `${fieldId}-note` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {cleared !== null && (
        <span className="field__ghost" aria-hidden="true" onAnimationEnd={() => setCleared(null)}>
          {cleared}
        </span>
      )}
      {secret && (
        <button type="button" className="field__clear" aria-label="Show password" aria-pressed={shown} data-testid={testId && `${testId}-show-button`} onClick={() => setShown(!shown)}>
          {shown ? <IconEyeOff className="field__cross" stroke={2} aria-hidden="true" /> : <IconEye className="field__cross" stroke={2} aria-hidden="true" />}
        </button>
      )}
      {clearable && value && (
        <button
          type="button"
          className="field__clear"
          aria-label={`Clear ${label.toLowerCase()}`}
          data-testid={testId && `${testId}-clear-button`}
          onClick={() => {
            setCleared(value)
            onChange('')
          }}
        >
          <IconX className="field__cross" stroke={2} aria-hidden="true" />
        </button>
      )}
    </span>
  )
  return (
    <div className={problem ? 'field field--wrong' : 'field'}>
      <label className="field__label" htmlFor={fieldId}>
        {label}
      </label>
      {beside ? (
        <span className="field__row">
          {box}
          {beside}
        </span>
      ) : (
        box
      )}
      {(problem || hint) && (
        <span key={problem ?? 'hint'} id={`${fieldId}-note`} className="field__note" role={problem ? 'alert' : undefined}>
          {problem || hint}
        </span>
      )}
    </div>
  )
}

type AreaProps = Omit<ComponentProps<'textarea'>, 'onChange' | 'value' | 'className'> & { label: string; value: string; onChange: (value: string) => void }

/** The same for text of more than a line. */
export function Area({ label, value, onChange, id, ...props }: AreaProps) {
  const own = useId()
  const fieldId = id ?? own
  return (
    <div className="field">
      <label className="field__label" htmlFor={fieldId}>
        {label}
      </label>
      <span className="field__box">
        <textarea rows={3} {...props} id={fieldId} className="field__input field__input--long" value={value} onChange={(event) => onChange(event.target.value)} />
      </span>
    </div>
  )
}
