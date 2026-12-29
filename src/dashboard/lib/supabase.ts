import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** What a sign-in link came back with, such as that it is too old. Read before the client tidies the address. */
export const linkProblem = new URLSearchParams(window.location.hash.slice(1)).get('error_description')

/** Null until .env names a project. */
export const supabase = url && key ? createClient(url, key) : null

/** For code that only runs once somebody is signed in. */
export function database() {
  if (!supabase) throw new Error('No Supabase project is set in .env')
  return supabase
}
