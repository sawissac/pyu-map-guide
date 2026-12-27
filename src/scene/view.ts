import * as THREE from 'three'
import type { Lens } from '../lib/lens'
import { getShot } from '../lib/shots'

/** What the camera is doing right now. Written by CameraRig, read when rendering. */
export type View = {
  lens: Lens
  focus: THREE.Vector3
  /** Whether someone is dragging the map. Drawing gets lighter meanwhile, so it keeps up with the hand. */
  dragging: boolean
  /** Whether a handheld draws fewer frames, because nobody has touched the map for a while. */
  idle: boolean
}

export function createView(): View {
  return { lens: { ...getShot('campus').lens }, focus: new THREE.Vector3(), dragging: false, idle: false }
}
