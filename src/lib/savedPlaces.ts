import { useSyncExternalStore } from 'react'

const STORE_KEY = 'campus-map-saved'
const listeners = new Set<() => void>()

function read(): readonly string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
  } catch {
    // Storage can be blocked or hold something else. Start with none saved.
    return []
  }
}

let saved = read()

/** Saves a place, or lets it go. Returns whether it is saved now. */
export function toggleSaved(id: string): boolean {
  const add = !saved.includes(id)
  saved = add ? [...saved, id] : saved.filter((other) => other !== id)
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(saved))
  } catch {
    // See read. It then lasts until the page closes.
  }
  listeners.forEach((listener) => listener())
  return add
}

export const savedPlaces = () => saved

export function subscribeToSaved(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Ids of the places the visitor has saved, oldest first. */
export function useSavedPlaces(): readonly string[] {
  return useSyncExternalStore(subscribeToSaved, savedPlaces)
}
