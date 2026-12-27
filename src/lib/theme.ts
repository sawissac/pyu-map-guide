import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const STORE_KEY = 'campus-map-theme'
/** Page background per theme. Matches --page in index.css. */
const PAGE: Record<Theme, string> = { light: '#ffffff', dark: '#0d1c21' }
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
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

let chosen = readSaved()

/** The visitor's own choice, or what their device is set to. */
const current = (): Theme => chosen ?? (darkQuery.matches ? 'dark' : 'light')

/** Puts the theme on the page itself, for the CSS tokens and the browser's own bars. */
function show() {
  const theme = current()
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE[theme])
  listeners.forEach((listener) => listener())
}

darkQuery.addEventListener('change', show)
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
