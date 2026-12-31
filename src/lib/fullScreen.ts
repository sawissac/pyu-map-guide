import { useSyncExternalStore } from 'react'

/** Browsers on an iPhone have no full screen for pages, and a page inside another may not be allowed it. */
export const CAN_FILL_SCREEN = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled)

const subscribe = (changed: () => void) => {
  document.addEventListener('fullscreenchange', changed)
  return () => document.removeEventListener('fullscreenchange', changed)
}
const filled = () => document.fullscreenElement !== null

/** Whether the app fills the screen. Follows along when it is left with Escape. */
export const useFullScreen = () => useSyncExternalStore(subscribe, filled)

/** Must be called from a click or a key press. The whole page is shown, so that every panel stays in view. */
export async function setFullScreen(on: boolean) {
  if (on === filled()) return
  try {
    if (on) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    else await document.exitFullscreen()
  } catch {
    // The browser said no, and the switch stays as it was.
  }
}
