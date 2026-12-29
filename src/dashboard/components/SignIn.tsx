import { IconArrowRight, IconPencil } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { CAMPUS_NAME } from '../../data/campus'
import { database, linkProblem } from '../lib/supabase'
import { CLOSED, standingOf } from '../lib/useAccess'
import { useSaving } from '../lib/useSaving'
import { Field } from './Field'
import { Reveal } from './Reveal'
import { SaveButton } from './SaveButton'
import './SignIn.css'

/** Words for the answers of Supabase Auth that somebody can act on. */
function said(error: { code?: string; message: string }): string {
  if (error.code === 'invalid_credentials') return 'That email and password do not match.'
  if (error.code === 'over_request_rate_limit') return 'Too many tries. Wait a while, then try again.'
  if (error.code === 'email_not_confirmed') return 'This email has not been confirmed yet.'
  if (/fetch|network|load failed/i.test(error.message)) return 'The database cannot be reached. Check your connection and try again.'
  return error.message
}

function Brand() {
  return (
    <p className="sign-in__brand">
      <img className="sign-in__mark" src="/favicon.svg" alt="" />
      {CAMPUS_NAME.name}
    </p>
  )
}

type SignInProps = {
  /** They were just signed out because their account was turned off, which is said. */
  closed: boolean
}

/** Asks for the email first, then opens into the password. */
export function SignIn({ closed }: SignInProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState<'email' | 'password'>('email')
  const signing = useSaving()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (signing.state !== 'idle') return
    if (step === 'email') {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) return signing.fail('Enter your whole email address, such as name@payap.ac.th.')
      signing.clear()
      return setStep('password')
    }
    if (!password) return signing.fail('Enter your password.')
    void signing.run(async () => {
      const { data, error } = await database().auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw new Error(said(error))
      if ((await standingOf(data.user.id)) === 'disabled') {
        await database().auth.signOut({ scope: 'local' })
        throw new Error(CLOSED)
      }
    })
  }

  return (
    <form className="sign-in" noValidate onSubmit={submit} data-testid="sign-in-content">
      <Brand />
      <h1 className="sign-in__heading">
        <Reveal text="Campus map dashboard" />
      </h1>
      {closed && step === 'email' && (
        <p className="sign-in__closed" role="alert" data-testid="sign-in-closed-message">
          {CLOSED}
        </p>
      )}
      <p className="sign-in__text">{linkProblem && step === 'email' ? `${linkProblem}. Sign in again.` : 'For the people who look after the map.'}</p>
      {step === 'email' ? (
        <Field
          key="email"
          label="Email"
          type="email"
          name="email"
          autoComplete="username"
          autoFocus
          clearable
          value={email}
          onChange={(value) => {
            setEmail(value)
            signing.clear()
          }}
          problem={signing.problem}
          fault={signing.fault}
          data-testid="sign-in-email-input"
        />
      ) : (
        <div className="sign-in__second">
          <button
            type="button"
            className="sign-in__who"
            aria-label={`${email.trim()}, change the email`}
            data-testid="sign-in-change-button"
            onClick={() => {
              signing.clear()
              setStep('email')
            }}
          >
            <span className="sign-in__address">{email.trim()}</span>
            <IconPencil className="sign-in__icon" stroke={1.9} aria-hidden="true" />
          </button>
          <Field
            label="Password"
            type="password"
            name="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(value) => {
              setPassword(value)
              signing.clear()
            }}
            problem={signing.problem}
            fault={signing.fault}
            data-testid="sign-in-password-input"
          />
        </div>
      )}
      <SaveButton state={signing.state} words={[step === 'email' ? 'Continue' : 'Sign in', 'Signing in', 'Welcome']} data-testid="sign-in-submit-button" />
      <a className="sign-in__more" href="/" data-testid="sign-in-map-link">
        Just looking for the map?
        <IconArrowRight className="sign-in__arrow" stroke={2} aria-hidden="true" />
      </a>
    </form>
  )
}
