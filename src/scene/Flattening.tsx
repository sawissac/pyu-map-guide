import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { View } from './view'

/** Seconds the model takes to turn into the flat map, or back. As long as the camera travels. */
const SECONDS = 1.7
/** The part of that in which it happens. Before and after it the camera is alone on its way. */
const FROM = 0.2
const TO = 0.85
/** Seconds the desk takes to go or come back where the map is flat already. */
const CLEAR_SECONDS = 1

type FlatteningProps = {
  view: View
  flat: boolean
  /** Whether the flat map shows by itself, without the desk and the room. */
  lite: boolean
  still: boolean
  /** Told when the map has become all flat, and when it no longer is. */
  onLaid: (laid: boolean) => void
}

/**
 * Says how flat the map is by now, for everything that changes with it. It goes on when a hand stops the camera on its
 * way, and turns round from where it is when the other map is picked before it is done.
 */
export function Flattening({ view, flat, lite, still, onLaid }: FlatteningProps) {
  const invalidate = useThree((state) => state.invalidate)
  const progress = useRef(flat ? 1 : 0)
  const cleared = useRef(lite ? 1 : 0)
  const laid = useRef(false)

  useEffect(() => invalidate(), [flat, lite, invalidate])

  // Before anything that reads it.
  useFrame((_, delta) => {
    const towards = (now: number, goal: number, seconds: number) => {
      if (now === goal) return now
      invalidate()
      const step = still ? 1 : Math.min(delta, 1 / 24) / seconds
      return goal > now ? Math.min(goal, now + step) : Math.max(goal, now - step)
    }
    // Between the two flat maps only the desk changes. Otherwise it goes along with the model.
    const alone = flat && progress.current === 1
    // No camera sets off first then, so it starts right at the press.
    if (alone && cleared.current !== (lite ? 1 : 0)) cleared.current = THREE.MathUtils.clamp(cleared.current, FROM, TO)
    cleared.current = towards(cleared.current, lite ? 1 : 0, alone ? CLEAR_SECONDS : SECONDS)
    progress.current = towards(progress.current, flat ? 1 : 0, SECONDS)
    view.flatness = THREE.MathUtils.smoothstep(progress.current, FROM, TO)
    view.blankness = THREE.MathUtils.smoothstep(cleared.current, FROM, TO)
    if (laid.current !== (view.flatness === 1)) {
      laid.current = view.flatness === 1
      onLaid(laid.current)
    }
  }, -2)

  return null
}
