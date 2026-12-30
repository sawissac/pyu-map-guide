import { IconTrash } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import './RemoveButton.css'

type RemoveButtonProps = {
  label: string
  /** Asked first when more goes with it than what is named. Without it, one press deletes, as it can be undone. */
  question?: string | null
  /** Why it cannot be deleted now. */
  blocked?: string | null
  /** The word on the button that goes ahead. */
  verb?: string
  onRemove: () => void
  testId: string
  /** Only the bin, for a row. */
  small?: boolean
}

/** Deletes something. The button opens into a question when there is something to know first. */
export function RemoveButton({ label, question, blocked, verb = 'Delete', onRemove, testId, small = false }: RemoveButtonProps) {
  /** After a question it is back, and takes the focus from it. */
  const [stage, setStage] = useState<'idle' | 'asking' | 'back'>('idle')
  const sheet = useRef<HTMLDivElement>(null)
  // It opens at the end of a long form.
  useEffect(() => {
    if (stage === 'asking') sheet.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [stage])

  const text = blocked ?? question
  if (stage !== 'asking' || !text) {
    return (
      <button
        type="button"
        className={small ? 'remove-button remove-button--small' : 'remove-button'}
        aria-label={small ? label : undefined}
        autoFocus={stage === 'back'}
        data-testid={`${testId}-button`}
        onClick={() => (text ? setStage('asking') : onRemove())}
      >
        <IconTrash className="remove-button__icon" stroke={1.9} aria-hidden="true" />
        {!small && label}
      </button>
    )
  }
  return (
    <div
      ref={sheet}
      className="remove-button__sheet"
      role="alertdialog"
      aria-label={label}
      data-testid={`${testId}-content`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setStage('back')
      }}
    >
      <p className="remove-button__question">{text}</p>
      <div className="remove-button__row">
        <button type="button" className="remove-button__choice" autoFocus data-testid={`${testId}-cancel-button`} onClick={() => setStage('back')}>
          {blocked ? 'Close' : 'Keep'}
        </button>
        {!blocked && (
          <button type="button" className="remove-button__choice remove-button__choice--final" data-testid={`${testId}-confirm-button`} onClick={onRemove}>
            {verb}
          </button>
        )}
      </div>
    </div>
  )
}
