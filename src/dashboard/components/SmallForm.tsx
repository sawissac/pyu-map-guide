import type { FormEvent, ReactNode } from 'react'
import type { SaveState } from '../lib/useSaving'
import { SaveButton } from './SaveButton'
import './SmallForm.css'

type SmallFormProps = {
  children: ReactNode
  state: SaveState
  problem: string | null
  /** Counts up each time it is refused, to shake the problem again. */
  fault: number
  /** What its button says. */
  verb: string
  onSubmit: () => void
  testId: string
}

/** A few fields that are saved on their own, in the middle of a panel. */
export function SmallForm({ children, state, problem, fault, verb, onSubmit, testId }: SmallFormProps) {
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (state === 'idle') onSubmit()
  }
  return (
    <form className="small-form" noValidate onSubmit={submit} data-testid={`${testId}-content`}>
      <div className="small-form__fields">{children}</div>
      {problem && (
        <p key={fault} className="small-form__problem" role="alert" data-testid={`${testId}-error-message`}>
          {problem}
        </p>
      )}
      <div className="small-form__foot">
        <SaveButton state={state} words={[verb, 'Saving', 'Saved']} data-testid={`${testId}-submit-button`} />
      </div>
    </form>
  )
}
