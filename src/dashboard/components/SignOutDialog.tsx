import { useEffect, useRef } from 'react'
import { database } from '../lib/supabase'
import { useSaving } from '../lib/useSaving'
import './SignOutDialog.css'

type SignOutDialogProps = {
  email: string
  /** Whether there are changes that would be lost. */
  unsaved: boolean
  /** Called when it closes and the admin stays signed in. */
  onClose: () => void
}

/** Asks before signing out. Signing out takes the whole dashboard away, and this with it. */
export function SignOutDialog({ email, unsaved, onClose }: SignOutDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { state, problem, run } = useSaving()

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const signOut = () =>
    void run(async () => {
      const { error } = await database().auth.signOut({ scope: 'local' })
      if (error) throw new Error('Signing out did not work. Check your connection and try again.')
    })

  return (
    <dialog ref={dialog} className="sign-out-dialog" aria-labelledby="sign-out-dialog-title" aria-describedby="sign-out-dialog-text" data-testid="sign-out-dialog-content" onClose={onClose}>
      <h2 id="sign-out-dialog-title" className="sign-out-dialog__title">
        Sign out?
      </h2>
      <p id="sign-out-dialog-text" className="sign-out-dialog__text">
        {unsaved && 'Your unsaved changes will be lost. '}
        You are signed in as {email}.
      </p>
      {problem && (
        <p className="sign-out-dialog__problem" role="alert" data-testid="sign-out-dialog-error-message">
          {problem}
        </p>
      )}
      <div className="sign-out-dialog__row">
        <button type="button" className="sign-out-dialog__choice" autoFocus data-testid="sign-out-dialog-cancel-button" onClick={() => dialog.current?.close()}>
          Stay signed in
        </button>
        <button type="button" className="sign-out-dialog__choice sign-out-dialog__choice--final" disabled={state !== 'idle'} data-testid="sign-out-dialog-confirm-button" onClick={signOut}>
          {state === 'idle' ? 'Sign out' : 'Signing out'}
        </button>
      </div>
    </dialog>
  )
}
