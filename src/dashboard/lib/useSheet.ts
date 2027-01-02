import { useCallback, useRef, useState, useSyncExternalStore, type FocusEvent, type MouseEvent, type PointerEvent } from 'react'

/** How high the panel stands on a phone: its title alone, half the screen, or nearly all of it. */
export type Stop = 'low' | 'mid' | 'full'

/** These match Dashboard.css. */
const LOW = 9.25 * 16
const MID = 0.54
const GAP = 12
/** What the buttons along the top of the map take. */
const BUTTONS = 60
/** Movement before a press counts as a drag, in CSS pixels. */
const SLOP = 6
/** How far ahead a flick is followed, in milliseconds. */
const FLICK = 140

/** A phone, where the panel lies under the map. A phone on its side has room for it beside the map. */
const stacked = window.matchMedia('(max-width: 560px), (max-width: 860px) and (min-height: 480px)')
const subscribe = (listener: () => void) => {
  stacked.addEventListener('change', listener)
  return () => stacked.removeEventListener('change', listener)
}
export const useStacked = () => useSyncExternalStore(subscribe, () => stacked.matches)

/** What the panel leaves free of a map this large. Taken at half height, whatever the panel is at, so the map holds still. */
export const freeOf = (box: { width: number; height: number }) =>
  stacked.matches ? { top: BUTTONS, width: box.width, height: box.height * (1 - MID) - BUTTONS } : { top: 0, width: box.width - Math.min(25 * 16, window.innerWidth * 0.46) - 16, height: box.height }

/** The panel as a sheet to drag up and down by whatever has `data-grip`. Beside the map it does nothing. */
export function useSheet(first: Stop = 'mid') {
  const [stop, setStop] = useState<Stop>(first)
  const sheet = useRef<HTMLElement>(null)
  const drag = useRef<{ id: number; from: number; height: number; y: number; at: number; speed: number; moved: boolean } | null>(null)
  /** Set from the end of a drag until the click that follows it. */
  const dragged = useRef(false)

  const heights = () => {
    const room = sheet.current?.parentElement?.querySelector<HTMLElement>('[data-sheet-room]')?.offsetHeight ?? window.innerHeight
    return { low: LOW, mid: room * MID, full: room - GAP }
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    dragged.current = false
    const target = event.target as Element
    const grip = target.closest('[data-grip]')
    if (!stacked.matches || event.button !== 0 || !sheet.current || !grip) return
    if (target.closest('button:not([data-grip])')) return
    // Held right away, since a quick mouse is off it by its next move. By the grip itself, so that a plain press still clicks it.
    grip.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, from: event.clientY, height: sheet.current.offsetHeight, y: event.clientY, at: event.timeStamp, speed: 0, moved: false }
  }
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current
    const node = sheet.current
    if (!d || !node || event.pointerId !== d.id) return
    if (!d.moved && Math.abs(event.clientY - d.from) < SLOP) return
    d.moved = true
    const passed = event.timeStamp - d.at
    if (passed > 0) d.speed = (d.y - event.clientY) / passed
    d.y = event.clientY
    d.at = event.timeStamp
    const { low, full } = heights()
    node.style.transition = 'none'
    node.style.height = `${Math.min(full, Math.max(low, d.height + d.from - event.clientY))}px`
  }
  const onPointerEnd = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current
    const node = sheet.current
    if (!d || !node || event.pointerId !== d.id) return
    drag.current = null
    if (!d.moved) return
    dragged.current = true
    // Held still before letting go is no flick.
    const goal = node.offsetHeight + (event.timeStamp - d.at < 80 ? d.speed * FLICK : 0)
    const all = heights()
    const near = (Object.keys(all) as Stop[]).reduce((best, s) => (Math.abs(all[s] - goal) < Math.abs(all[best] - goal) ? s : best))
    // Read in between, so that it glides from where the finger left it.
    node.style.transition = ''
    void node.offsetHeight
    node.style.height = ''
    setStop(near)
  }
  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    if (!dragged.current) return
    dragged.current = false
    event.stopPropagation()
    event.preventDefault()
  }
  /** Typing needs room above the keyboard, and a list to choose from needs it for itself. */
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    if (stacked.matches && event.target.matches('input, textarea, [role=option]')) setStop('full')
  }

  /** At least half open, for something that was just opened. */
  const raise = useCallback(() => setStop((now) => (now === 'low' ? 'mid' : now)), [])
  /** No more than half open, for something on the map. */
  const lower = useCallback(() => setStop((now) => (now === 'full' ? 'mid' : now)), [])

  return { stop, setStop, raise, lower, sheet, handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onClickCapture, onFocus } }
}
