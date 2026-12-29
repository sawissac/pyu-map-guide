import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type Access =
  /** `signedIn` once it is known who it is, and only the list of admins is still to be asked. */
  | { state: 'checking'; signedIn: boolean }
  | { state: 'out' }
  /** Signed in, but not on the list of admins. */
  | { state: 'stranger'; email: string }
  | { state: 'admin'; email: string }
  | { state: 'failed'; email: string }

/** Whether somebody is signed in, and may use the dashboard. The database checks again on every change. */
export function useAccess() {
  const [user, setUser] = useState<{ id: string; email: string } | null | undefined>(supabase ? undefined : null)
  const [answer, setAnswer] = useState<{ for: string; state: 'stranger' | 'admin' | 'failed' } | null>(null)
  const [tries, setTries] = useState(0)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const next = session?.user
      // The same person is told of again whenever their pass is renewed.
      setUser((now) => (next ? (now?.id === next.id ? now : { id: next.id, email: next.email ?? '' }) : null))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !user) return
    let current = true
    void supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', user.id)
      .then(({ data, error }) => {
        if (current) setAnswer({ for: user.id, state: error ? 'failed' : data.length > 0 ? 'admin' : 'stranger' })
      })
    return () => {
      current = false
    }
  }, [user, tries])

  const retry = useCallback(() => {
    setAnswer(null)
    setTries((n) => n + 1)
  }, [])

  const access: Access =
    user === undefined ? { state: 'checking', signedIn: false } : user === null ? { state: 'out' } : answer?.for === user.id ? { state: answer.state, email: user.email } : { state: 'checking', signedIn: true }
  return { access, retry }
}
