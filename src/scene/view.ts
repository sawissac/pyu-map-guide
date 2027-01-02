import * as THREE from 'three'
import type { Zone } from '../lib/focusZone'
import type { Lens } from '../lib/lens'
import type { PhotoSettings } from '../lib/photo'
import { getShot } from '../lib/shots'

/** Photo mode, as the lens needs it. */
export type PhotoView = {
  settings: PhotoSettings
  /** The point in focus. */
  focus: THREE.Vector3
  /** Moves the focus to a spot and leaves it there. */
  focusOn: (spot: THREE.Vector3) => void
  /** What will be in the picture, in CSS pixels from the top left of the canvas. */
  frame: { x: number; y: number; width: number; height: number }
  /** Where in the canvas to focus next, in the same pixels. Answered once a frame is drawn. */
  aim: { at: THREE.Vector2; found: (spot: THREE.Vector3) => void } | null
  /** A picture asked for, with its longer side in pixels. */
  order: { longSide: number; done: (picture: HTMLCanvasElement | null) => void } | null
}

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
  /** How far a plain sheet hides what is around the flat map, from 0 to 1. Written by Flattening. */
  blankness: number
  /** Whether the memory of all but the Lite map is free, so that nothing may be drawn that would fill it again. Written by LiteMemory. */
  freed: boolean
  /** Whether someone is dragging the map. Drawing gets lighter meanwhile, so it keeps up with the hand. */
  dragging: boolean
  /** Whether the camera moves over the map, by hand or by itself. Not while exploring or in photo mode. */
  moving: boolean
  /** Whether a handheld draws fewer frames, because nobody has touched the map for a while. */
  idle: boolean
  /** Whether the next frame draws the shadows of one of the two lights again. Set by AnimationClock, cleared by LightRig. */
  shadowDue: boolean
  /** Whether the polygons of the model show, which takes about twice the work. Written by CinemaRenderer. */
  polygons: boolean
  /** All that is not on the board. Written by Surroundings. */
  surroundings: THREE.Object3D | null
  /** How much longer photo mode makes the lens. 1 outside it. */
  zoom: number
  /** How far photo mode tips the camera over sideways, in degrees. */
  roll: number
  /** Null outside photo mode. */
  photo: PhotoView | null
}

export function createView(): View {
  return {
    lens: { ...getShot('campus').lens },
    focus: new THREE.Vector3(),
    zone: null,
    zoneStrength: 0,
    lensBlur: 1,
    flatness: 0,
    blankness: 0,
    freed: false,
    dragging: false,
    moving: false,
    idle: false,
    shadowDue: false,
    polygons: false,
    surroundings: null,
    zoom: 1,
    roll: 0,
    photo: null,
  }
}

/** Whether the flat map is all there is to see on the board, so that nothing under it needs to be drawn. */
export const isBare = (view: View) => view.flatness === 1 && !view.photo

/** What the page can ask of the camera. */
export type CameraHandle = { zoomBy: (factor: number) => void }
