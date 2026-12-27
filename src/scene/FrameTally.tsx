import { useFrame } from '@react-three/fiber'
import { frameCount } from '../lib/frameCount'

/** Counts the frames that are really drawn, for FpsCounter. */
export function FrameTally() {
  useFrame(() => {
    frameCount.drawn += 1
  })
  return null
}
