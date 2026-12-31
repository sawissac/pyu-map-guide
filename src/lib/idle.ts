import { useSyncExternalStore } from 'react'

/** How long the page is left alone before it goes to sleep, in milliseconds. */
const IDLE_AFTER = 60_000
/** The same once someone works in another window, with this one still in sight. A page out of sight sleeps at once. */
const LEFT_AFTER = 3_000

/** Signs that someone is at the page, besides pointers and keys. */
const SIGNS = ['wheel', 'touchmove', 'input', 'resize'] as const

const listeners = new Set<() => void>()
/** Pointers held down. Holding the joystick still is no idling. */
const held = new Set<number>()
let asleep = false
/** Whether another window has the focus. Known from having lost it, as not every browser says so when asked. */
let left = false
let touched = 0
let timer = 0
/** Whether the press that ended the sleep has yet to end in a click. */
let waking = false
let at = { x: NaN, y: NaN }

function set(next: boolean) {
  if (asleep === next) return
  asleep = next
  // Stops what the style sheets keep moving. See --motion in index.css.
  document.documentElement.toggleAttribute('data-asleep', next)
  listeners.forEach((tell) => tell())
}

/** Goes to sleep if it is time, and otherwise looks again when it could be. */
function check() {
  window.clearTimeout(timer)
  if (asleep) return
  if (held.size > 0) touched = performance.now()
  const wait = touched + (left ? LEFT_AFTER : IDLE_AFTER) - performance.now()
  if (wait <= 0) set(true)
  else timer = window.setTimeout(check, wait)
}

function touch() {
  if (document.hidden) return
  touched = performance.now()
  if (!asleep) return
  set(false)
  check()
}

const press = (event: PointerEvent) => {
  waking = asleep
  // It only wakes the page, and presses nothing that was out of sight.
  if (asleep) event.stopPropagation()
  held.add(event.pointerId)
  touch()
}

const release = (event: PointerEvent) => {
  held.delete(event.pointerId)
  touch()
}

const travel = (event: PointerEvent) => {
  // Let go of where the page could not hear it.
  if (event.buttons === 0) held.delete(event.pointerId)
  // Browsers also report a mouse at rest when the page changes under it, as it does when the idle screen comes up.
  if (event.screenX === at.x && event.screenY === at.y) return
  at = { x: event.screenX, y: event.screenY }
  touch()
}

const click = (event: MouseEvent) => {
  if (!waking) return
  waking = false
  event.stopPropagation()
  event.preventDefault()
}

const type = (event: KeyboardEvent) => {
  if (asleep && !event.metaKey && !event.ctrlKey && !event.altKey) {
    event.stopPropagation()
    event.preventDefault()
  }
  touch()
}

const leave = () => {
  left = true
  held.clear()
  touched = performance.now()
  check()
}

const comeBack = () => {
  left = false
  touch()
  check()
}

const see = () => {
  if (!document.hidden) {
    comeBack()
    return
  }
  held.clear()
  window.clearTimeout(timer)
  set(true)
}

function subscribe(tell: () => void) {
  listeners.add(tell)
  if (listeners.size === 1) {
    // On the window and first of all, so that what wakes the page goes no further.
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('pointermove', travel, { capture: true, passive: true })
    window.addEventListener('click', click, true)
    window.addEventListener('keydown', type, true)
    for (const sign of SIGNS) window.addEventListener(sign, touch, { capture: true, passive: true })
    window.addEventListener('blur', leave)
    window.addEventListener('focus', comeBack)
    document.addEventListener('visibilitychange', see)
    see()
  }
  return () => {
    listeners.delete(tell)
    if (listeners.size > 0) return
    window.removeEventListener('pointerdown', press, true)
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', release, true)
    window.removeEventListener('pointermove', travel, true)
    window.removeEventListener('click', click, true)
    window.removeEventListener('keydown', type, true)
    for (const sign of SIGNS) window.removeEventListener(sign, touch, true)
    window.removeEventListener('blur', leave)
    window.removeEventListener('focus', comeBack)
    document.removeEventListener('visibilitychange', see)
    window.clearTimeout(timer)
    held.clear()
    set(false)
  }
}

/** Whether the page sleeps right now, for what runs outside React. */
export const isAsleep = () => asleep

/**
 * Whether the page sleeps, because nobody touched it for a while or because they went elsewhere. Any sign of them wakes
 * it. It only ever sleeps while something uses this.
 */
export const useAsleep = () => useSyncExternalStore(subscribe, isAsleep)
