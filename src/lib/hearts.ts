import { useSyncExternalStore } from 'react'
import { campusData, subscribeToCampus } from './campusData'
import { savedPlaces, subscribeToSaved } from './savedPlaces'

/*
 * How many visitors gave each building a heart. Saving a place gives it one, and letting it go takes it back. The browser
 * keeps which hearts the database knows of and sends the rest, so one pressed without a connection still counts later. The
 * database is told a random id made up here, and nothing else about the visitor. It is set up in supabase/hearts.sql.
 */

const SENT_KEY = 'campus-map-hearts'
const VISITOR_KEY = 'campus-map-visitor'
const URL_BASE = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    // Storage can be blocked.
    return null
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // See stored. It then lasts until the page closes.
  }
}

function readSent(): readonly string[] {
  try {
    const sent: unknown = JSON.parse(stored(SENT_KEY) ?? '[]')
    return Array.isArray(sent) ? sent.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

/** The hearts of this visitor that the database knows of. */
let sent = readSent()
let visitor = stored(VISITOR_KEY)

type Counts = Record<string, number>

/** Counts that came back since the campus was last read. */
let answers: Counts = {}
let answersFor: Counts | undefined

/** With this visitor's own hearts in it at once, before the database has answered. Null while there are no counts to show. */
function count(): Counts | null {
  const read = campusData().hearts
  if (!read) return null
  if (read !== answersFor) {
    answersFor = read
    answers = {}
  }
  const counts = { ...read, ...answers }
  const saved = savedPlaces()
  for (const id of saved) if (id in counts && !sent.includes(id)) counts[id] += 1
  for (const id of sent) if (id in counts && !saved.includes(id)) counts[id] = Math.max(0, counts[id] - 1)
  return counts
}

let counts = count()
const listeners = new Set<() => void>()

function changed() {
  counts = count()
  listeners.forEach((listener) => listener())
}

async function send(id: string, on: boolean): Promise<number | null> {
  if (!visitor) {
    visitor = crypto.randomUUID()
    store(VISITOR_KEY, visitor)
  }
  const answer = await fetch(`${URL_BASE}/rest/v1/rpc/set_heart`, {
    method: 'POST',
    headers: { apikey: KEY ?? '', 'content-type': 'application/json' },
    body: JSON.stringify({ p_slug: id, p_visitor: visitor, p_on: on }),
    signal: AbortSignal.timeout(12_000),
  })
  if (!answer.ok) throw new Error(`set_heart: ${answer.status}`)
  return (await answer.json()) as number | null
}

let sending = false

/** Tells the database of the hearts it does not know of yet, one after the other. */
async function sync() {
  if (sending || !URL_BASE || !KEY) return
  sending = true
  try {
    for (;;) {
      const known = campusData().hearts
      if (!known) return
      const saved = savedPlaces()
      const id = saved.find((s) => s in known && !sent.includes(s)) ?? sent.find((s) => !saved.includes(s))
      if (!id) return
      const on = saved.includes(id)
      const now = await send(id, on)
      sent = on ? [...sent, id] : sent.filter((s) => s !== id)
      store(SENT_KEY, JSON.stringify(sent))
      if (now !== null) answers = { ...answers, [id]: now }
      changed()
    }
  } catch (error) {
    // Tried again on the next press or visit.
    console.warn('A heart could not be sent.', error)
  } finally {
    sending = false
  }
}

const onChange = () => {
  changed()
  void sync()
}
subscribeToSaved(onChange)
subscribeToCampus(onChange)
void sync()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Hearts by landmark id, or null when they are not known. */
export const useHearts = () => useSyncExternalStore(subscribe, () => counts)
