import { useEffect, useSyncExternalStore } from 'react'
import type { ChibiLook, ChibiMove } from './chibiLooks'

/*
 * Small pictures of the boy and the girl in 3D, for buttons. The page asks for them, and the scene draws them with the
 * same models as on the map, so they always show what one gets.
 */

/** All of one, or down to the shoulders. */
export type Portrait = ChibiLook & { move: ChibiMove; crop: 'whole' | 'bust' }

/** Pictures to keep. Those that are still on the page are asked for again. */
const KEPT = 300

const made = new Map<string, string>()
const wanted = new Map<string, Portrait>()
const listeners = new Set<() => void>()
/** Told when there is something to draw. */
let wake: (() => void) | null = null

const keyOf = ({ who, hair, face, colors, extra, move, crop }: Portrait) => [who, hair, face, colors, extra ? 1 : 0, move, crop].join(' ')
const tell = () => listeners.forEach((listener) => listener())

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The address of a picture, once it is drawn. */
export function usePortrait(portrait: Portrait | null): string | undefined {
  const key = portrait && keyOf(portrait)
  const picture = useSyncExternalStore(subscribe, () => (key ? made.get(key) : undefined))
  useEffect(() => {
    if (!key || !portrait || picture || wanted.has(key)) return
    wanted.set(key, portrait)
    tell()
    wake?.()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the key says all there is about it
  }, [key, picture])
  return picture
}

export const usePortraitsWanted = () => useSyncExternalStore(subscribe, () => wanted.size > 0)

/** Has `draw` called for a few of the wanted ones, and hands out what it gives back. Returns whether there are more. */
export function drawPortraits(most: number, draw: (portrait: Portrait) => string): boolean {
  const now = [...wanted].slice(0, most)
  if (now.length === 0) return false
  for (const [key, portrait] of now) {
    wanted.delete(key)
    made.set(key, draw(portrait))
  }
  for (const key of made.keys()) {
    if (made.size <= KEPT) break
    made.delete(key)
  }
  tell()
  return wanted.size > 0
}

export function onPortraitWanted(call: () => void) {
  wake = call
  return () => {
    wake = null
  }
}
