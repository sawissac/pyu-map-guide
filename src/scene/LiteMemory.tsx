import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import type { Texture } from 'three'
import { freeUnseen } from '../lib/freeMemory'
import { isBare, type View } from './view'

/** How long the Lite map shows by itself before the rest goes, in milliseconds. Whoever only passes by it waits for nothing. */
const AFTER = 600

/**
 * Frees the memory of the 3D and the 2D map once the Lite map has taken their place: the model, its textures and shadows,
 * the desk and the room. All of it comes back by itself when one of them is picked again. For the
 * model the textures come one with each frame, since all at once would hold up the camera on its way.
 */
export function LiteMemory({ view, flat }: { view: View; /** Whether the map that was picked is a flat one. */ flat: boolean }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const since = useRef(0)
  const owed = useRef<Texture[]>([])

  // After all that decides what shows, and before the shadows and the picture are drawn.
  useFrame(({ scene }) => {
    if (view.blankness < 1 || !isBare(view)) {
      since.current = 0
      view.freed = false
      const next = flat ? undefined : owed.current.pop()
      if (next) {
        gl.initTexture(next)
        invalidate()
      }
      return
    }
    if (view.freed) return
    const now = performance.now()
    since.current ||= now
    if (now - since.current < AFTER) {
      invalidate()
      return
    }
    owed.current = freeUnseen(scene, gl)
    view.freed = true
  }, 0.8)

  return null
}
