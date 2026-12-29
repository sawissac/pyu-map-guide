import { useSyncExternalStore } from 'react'

const STORE_KEY = 'campus-dashboard-kept'
const listeners = new Set<() => void>()

function read(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []
  } catch {
    // Storage can be blocked or hold something else. The hearts then last until the page closes.
    return []
  }
}

let kept = read()

export function toggleKept(id: string) {
  kept = kept.includes(id) ? kept.filter((k) => k !== id) : [...kept, id]
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(kept))
  } catch {
    // See read.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Buildings this admin keeps at the top of the list, on this device. */
export const useKept = () => useSyncExternalStore(subscribe, () => kept)
