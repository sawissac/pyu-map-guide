import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type Access =
  /** `signedIn` once it is known who it is, and only the list of admins is still to be asked. */
  | { state: 'checking'; signedIn: boolean }
  /** `closed` when they were signed out because their account was turned off. */
  | { state: 'out'; closed: boolean }
  /** Signed in, but not on the list of admins. */
  | { state: 'stranger'; email: string }
  | { state: 'admin'; email: string }
  | { state: 'failed'; email: string }

type Standing = 'stranger' | 'admin' | 'disabled' | 'failed'

/** How often it is asked again whether they may still be here, in ms. */
const ASK_MS = 10_000

export const CLOSED = 'This account is turned off. Ask the developer to turn it on again.'

/** What the list of admins says about somebody. */
export async function standingOf(id: string): Promise<Standing> {
  if (!supabase) return 'failed'
  // All of it, as asking for a column that a database not yet updated lacks would fail.
  const { data, error } = await supabase.from('admins').select('*').eq('user_id', id)
  if (error) return 'failed'
  if (data.length === 0) return 'stranger'
  return data[0].status === 'disabled' ? 'disabled' : 'admin'
}

/** Whether somebody is signed in, and may use the dashboard. The database checks again on every change. */
export function useAccess() {
  /** `fresh` when they signed in just now, on this page. */
  const [user, setUser] = useState<{ id: string; email: string; fresh: boolean } | null | undefined>(supabase ? undefined : null)
  const [answer, setAnswer] = useState<{ for: string; state: Standing } | null>(null)
  const [closed, setClosed] = useState(false)
  const [tries, setTries] = useState(0)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const next = session?.user
      // The same person is told of again whenever their pass is renewed.
      setUser((now) => (next ? (now?.id === next.id ? now : { id: next.id, email: next.email ?? '', fresh: now === null }) : null))
      if (!next) setAnswer(null)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !user) return
    let current = true
    let inside = !user.fresh
    const ask = async () => {
      const state = await standingOf(user.id)
      if (!current) return
      // Without a connection, what was known last still holds.
      setAnswer((last) => (last?.for === user.id && (state === 'failed' || state === last.state) ? last : { for: user.id, state }))
      if (state === 'admin') {
        inside = true
        setClosed(false)
      }
      // Somebody still at the sign-in is told there, and signed out by it.
      if (state === 'disabled' && inside) {
        setClosed(true)
        void supabase?.auth.signOut({ scope: 'local' })
      }
    }
    const askIfSeen = () => {
      if (document.visibilityState === 'visible') void ask()
    }
    void ask()
    const timer = setInterval(askIfSeen, ASK_MS)
    document.addEventListener('visibilitychange', askIfSeen)
    return () => {
      current = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', askIfSeen)
    }
  }, [user, tries])

  const retry = useCallback(() => {
    setAnswer(null)
    setTries((n) => n + 1)
  }, [])

  const state = user && answer?.for === user.id ? answer.state : null
  let access: Access
  if (user === undefined) access = { state: 'checking', signedIn: false }
  else if (user === null || state === 'disabled') access = { state: 'out', closed }
  else if (state) access = { state, email: user.email }
  // The sign-in stays until the answer is there, as it may turn them away.
  else access = user.fresh && tries === 0 ? { state: 'out', closed: false } : { state: 'checking', signedIn: true }
  return { access, retry }
}
