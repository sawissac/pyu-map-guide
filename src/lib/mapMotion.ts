import { useSyncExternalStore } from 'react'
import { DRAG_LIMIT } from './space'

/** How long the map must be left alone before it counts as still, in milliseconds. It glides on a little after a drag. */
const SETTLE = 700

/** Fingers, or the mouse, held down on the map, and where each went down. */
const held = new Map<number, { x: number; y: number }>()
const listeners = new Set<() => void>()
let moving = false
let timer = 0

function set(next: boolean) {
  if (moving === next) return
  moving = next
  listeners.forEach((tell) => tell())
}

function settle() {
  window.clearTimeout(timer)
  timer = window.setTimeout(() => set(false), SETTLE)
}

function move() {
  window.clearTimeout(timer)
  set(true)
}

/** The map itself, or a marker on it. */
const onMap = (target: EventTarget | null) => target instanceof Element && (target.matches('canvas') || target.closest('[data-marker-layer]') !== null)

const press = (event: PointerEvent) => {
  if (onMap(event.target)) held.set(event.pointerId, { x: event.clientX, y: event.clientY })
}

const release = (event: PointerEvent) => {
  if (held.delete(event.pointerId) && held.size === 0 && moving) settle()
}

const travel = (event: PointerEvent) => {
  const start = held.get(event.pointerId)
  if (!start) return
  // Let go of where the page could not hear it.
  if (event.buttons === 0) release(event)
  else if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_LIMIT) move()
}

const turn = (event: WheelEvent) => {
  if (!onMap(event.target)) return
  move()
  if (held.size === 0) settle()
}

const forget = () => {
  held.clear()
  if (moving) settle()
}

function subscribe(tell: () => void) {
  if (listeners.size === 0) {
    // On the window and first of all, as the map keeps a drag to itself.
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('pointermove', travel, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('wheel', turn, { capture: true, passive: true })
    window.addEventListener('blur', forget)
  }
  listeners.add(tell)
  return () => {
    listeners.delete(tell)
    if (listeners.size > 0) return
    window.removeEventListener('pointerdown', press, true)
    window.removeEventListener('pointermove', travel, true)
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', release, true)
    window.removeEventListener('wheel', turn, true)
    window.removeEventListener('blur', forget)
    window.clearTimeout(timer)
    held.clear()
    moving = false
  }
}

/** Whether someone is moving the map right now, with a finger, a mouse or a trackpad. A press that stays put is no move. */
export const useMapMoving = () => useSyncExternalStore(subscribe, () => moving)
