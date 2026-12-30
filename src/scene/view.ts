import * as THREE from 'three'
import type { Zone } from '../lib/focusZone'
import type { Lens } from '../lib/lens'
import { getShot } from '../lib/shots'

/** What the camera is doing right now. Written by CameraRig, read when rendering. */
export type View = {
  lens: Lens
  focus: THREE.Vector3
  /** The ground that stays sharp in a close-up, and how much it counts, from 0 to 1. */
  zone: Zone | null
  zoneStrength: number
  /** How much the lens blurs, from 0 to 1. Less only when far from a picked house. */
  lensBlur: number
  /** How far the model has turned into the flat map, from 0 to 1. Written by Flattening. */
  flatness: number
  /** Whether someone is dragging the map. Drawing gets lighter meanwhile, so it keeps up with the hand. */
  dragging: boolean
  /** Whether a handheld draws fewer frames, because nobody has touched the map for a while. */
  idle: boolean
}

export function createView(): View {
  return { lens: { ...getShot('campus').lens }, focus: new THREE.Vector3(), zone: null, zoneStrength: 0, lensBlur: 1, flatness: 0, dragging: false, idle: false }
}

/** What the page can ask of the camera. */
export type CameraHandle = { zoomBy: (factor: number) => void }
