import { IconArrowRight, IconPencil } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { database, linkProblem } from '../lib/supabase'
import { useSaving } from '../lib/useSaving'
import { Field } from './Field'
import { Reveal } from './Reveal'
import { SaveButton } from './SaveButton'
import './SignIn.css'

/** Words for the answers of Supabase Auth that somebody can act on. */
function said(error: { code?: string; message: string }): string {
  if (error.code === 'invalid_credentials') return 'That email and password do not match.'
  if (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit') return 'Too many tries. Wait a while, or use your password.'
  if (error.code === 'email_address_not_authorized') return 'Email links are not set up for this address. Use your password.'
  if (error.code === 'email_not_confirmed') return 'This email has not been confirmed yet.'
  if (/fetch|network|load failed/i.test(error.message)) return 'The database cannot be reached. Check your connection and try again.'
  return error.message
}

/** Asks for the email first, then opens into the password or a link by email. */
export function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState<'email' | 'password' | 'sent'>('email')
  const signing = useSaving()
  const sending = useSaving()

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
      const { error } = await database().auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw new Error(said(error))
    })
  }
  const sendLink = () =>
    void sending.run(async () => {
      const { error } = await database().auth.signInWithOtp({
        email: email.trim(),
        // Only people who were added in Supabase get in.
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/dashboard` },
      })
      // Not said, so that nobody can find out who has an account.
      if (error && error.code !== 'otp_disabled' && error.code !== 'user_not_found') throw new Error(said(error))
      setStep('sent')
    })

  if (step === 'sent') {
    return (
      <section className="sign-in" data-testid="sign-in-sent-message">
        <h1 className="sign-in__heading">
          <Reveal text="Check your email" />
        </h1>
        <p className="sign-in__text">If {email.trim()} belongs to an admin, a link is on its way. Open it on this device.</p>
        <button type="button" className="sign-in__link" data-testid="sign-in-back-button" onClick={() => setStep('email')}>
          Use another way
        </button>
      </section>
    )
  }
  return (
    <form className="sign-in" noValidate onSubmit={submit} data-testid="sign-in-content">
      <h1 className="sign-in__heading">
        <Reveal text="Campus map dashboard" />
      </h1>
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
            problem={signing.problem ?? sending.problem}
            fault={signing.fault + sending.fault}
            data-testid="sign-in-password-input"
          />
        </div>
      )}
      <SaveButton state={signing.state} words={[step === 'email' ? 'Continue' : 'Sign in', 'Signing in', 'Welcome']} data-testid="sign-in-submit-button" />
      {step === 'password' && (
        <button type="button" className="sign-in__link" disabled={sending.state === 'busy'} data-testid="sign-in-link-button" onClick={sendLink}>
          {sending.state === 'busy' ? 'Sending the link' : 'Email me a sign-in link instead'}
        </button>
      )}
      <a className="sign-in__more" href="/" data-testid="sign-in-map-link">
        Just looking for the map?
        <IconArrowRight className="sign-in__arrow" stroke={2} aria-hidden="true" />
      </a>
    </form>
  )
}
