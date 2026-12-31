import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { View } from './view'

/** Seconds the model takes to turn into the flat map, or back. As long as the camera travels. */
const SECONDS = 1.7
/** The part of that in which it happens. Before and after it the camera is alone on its way. */
const FROM = 0.2
const TO = 0.85

type FlatteningProps = {
  view: View
  flat: boolean
  still: boolean
  /** Told when the map has become all flat, and when it no longer is. */
  onLaid: (laid: boolean) => void
}

/**
 * Says how flat the map is by now, for everything that changes with it. It goes on when a hand stops the camera on its
 * way, and turns round from where it is when the other map is picked before it is done.
 */
export function Flattening({ view, flat, still, onLaid }: FlatteningProps) {
  const invalidate = useThree((state) => state.invalidate)
  const progress = useRef(flat ? 1 : 0)
  const laid = useRef(false)

  useEffect(() => invalidate(), [flat, invalidate])

  // Before anything that reads it.
  useFrame((_, delta) => {
    const goal = flat ? 1 : 0
    if (progress.current !== goal) {
      const step = still ? 1 : Math.min(delta, 1 / 24) / SECONDS
      progress.current = goal > progress.current ? Math.min(goal, progress.current + step) : Math.max(goal, progress.current - step)
      invalidate()
    }
    view.flatness = THREE.MathUtils.smoothstep(progress.current, FROM, TO)
    if (laid.current !== (view.flatness === 1)) {
      laid.current = view.flatness === 1
      onLaid(laid.current)
    }
  }, -2)

  return null
}
