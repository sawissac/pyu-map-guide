import { IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import { useSaving } from '../lib/useSaving'
import './RemoveButton.css'

type RemoveButtonProps = {
  label: string
  /** What goes with it, asked before anything is deleted. */
  question: string
  onRemove: () => Promise<void>
  testId: string
  /** Only the bin, for a row. */
  small?: boolean
}

/** Deletes something. The button opens into the question, so that one press is never enough. */
export function RemoveButton({ label, question, onRemove, testId, small = false }: RemoveButtonProps) {
  const [asking, setAsking] = useState(false)
  const { state, problem, fault, run, clear } = useSaving()
  if (!asking) {
    return (
      <button
        type="button"
        className={small ? 'remove-button remove-button--small' : 'remove-button'}
        aria-label={small ? label : undefined}
        data-testid={`${testId}-button`}
        onClick={() => {
          clear()
          setAsking(true)
        }}
      >
        <IconTrash className="remove-button__icon" stroke={1.9} aria-hidden="true" />
        {!small && label}
      </button>
    )
  }
  return (
    <div key={fault} className={fault > 0 ? 'remove-button__sheet remove-button__sheet--shaking' : 'remove-button__sheet'} role="alertdialog" aria-label={label} data-testid={`${testId}-content`}>
      <p className="remove-button__question">{problem ?? question}</p>
      <div className="remove-button__row">
        <button type="button" className="remove-button__choice" autoFocus data-testid={`${testId}-cancel-button`} onClick={() => setAsking(false)}>
          Keep
        </button>
        <button
          type="button"
          className="remove-button__choice remove-button__choice--final"
          disabled={state === 'busy'}
          data-testid={`${testId}-confirm-button`}
          onClick={() => void run(onRemove)}
        >
          {state === 'busy' ? 'Deleting' : 'Delete'}
        </button>
      </div>
    </div>
  )
}
