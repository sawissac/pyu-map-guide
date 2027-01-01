import { useSyncExternalStore } from 'react'

const STORE_KEY = 'campus-map-announcements-read'
const listeners = new Set<() => void>()

function read(): readonly string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]')
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch {
    // Storage can be blocked or hold something else. All of them are new then.
    return []
  }
}

let known = read()

/** Remembers that the visitor has seen these, so that the map does not bring them up again. */
export function markRead(ids: string[]) {
  const fresh = ids.filter((id) => !known.includes(id))
  if (fresh.length === 0) return
  known = [...known, ...fresh]
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(known))
  } catch {
    // See read. It then lasts until the page closes.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Ids of the announcements the visitor has seen. */
export const useReadAnnouncements = (): readonly string[] => useSyncExternalStore(subscribe, () => known)
