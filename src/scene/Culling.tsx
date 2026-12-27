import { useFrame } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { clayUniforms } from '../lib/clayMaterial'
import type { Culler } from '../lib/culling'
import type { View } from './view'

type CullingProps = {
  view: View
  culler: Culler
  /** Whether the loading screen has lifted. Until then everything is drawn, so that all of it is loaded. */
  revealed: boolean
}

/** Sorts out what to draw, after the camera has moved and before the frame is drawn. */
export function Culling({ view, culler, revealed }: CullingProps) {
  useFrame(({ camera, gl, clock }) => {
    const sun = clayUniforms.uSunDir.value
    const added = culler.update(camera as PerspectiveCamera, view.focus, sun, clock.elapsedTime, !revealed)
    if (added) gl.shadowMap.needsUpdate = true
  }, 0.5)

  return null
}
