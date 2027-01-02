import { useSyncExternalStore } from 'react'
import { opened } from './viewLink'

export type Theme = 'light' | 'dark'

const STORE_KEY = 'campus-map-theme'
/** Page background per theme. Matches --page in index.css. */
const PAGE: Record<Theme, string> = { light: '#dbe8f0', dark: '#090d12' }
/** For whoever has not picked one, whatever their device is set to. */
const DEFAULT: Theme = 'dark'
const listeners = new Set<() => void>()

function readSaved(): Theme | null {
  try {
    const saved = localStorage.getItem(STORE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : null
  } catch {
    // Storage can be blocked. The choice then lasts until the page closes.
    return null
  }
}

// A link can ask for one. It is not saved, as it was not the visitor who picked it.
let chosen = opened.theme ?? readSaved()

const current = (): Theme => chosen ?? DEFAULT

/** Puts the theme on the page itself, for the CSS tokens and the browser's own bars. */
function show() {
  const theme = current()
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE[theme])
  listeners.forEach((listener) => listener())
}

show()

export function setTheme(theme: Theme) {
  chosen = theme
  try {
    localStorage.setItem(STORE_KEY, theme)
  } catch {
    // See readSaved.
  }
  show()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current)
}
