import * as THREE from 'three'
import type { Lens } from '../lib/lens'
import { getShot } from '../lib/shots'

/** What the camera is doing right now. Written by CameraRig, read when rendering. */
export type View = {
  lens: Lens
  focus: THREE.Vector3
}

export function createView(): View {
  return { lens: { ...getShot('campus').lens }, focus: new THREE.Vector3() }
}
