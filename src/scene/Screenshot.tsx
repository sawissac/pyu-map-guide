import { useFrame } from '@react-three/fiber'
import { developPicture } from '../lib/screenshot'

/** Takes the picture someone asked for, after CinemaRenderer has drawn the frame. */
export function Screenshot() {
  useFrame(({ gl }) => developPicture(gl.domElement), 2)
  return null
}
