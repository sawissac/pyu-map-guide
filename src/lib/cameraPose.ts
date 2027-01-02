import * as THREE from 'three'
import type { Lens } from './lens'

/** Where the camera stands: what it looks at, from which side, how steeply and how far off, and through which lens. */
export type Pose = {
  target: THREE.Vector3
  /** Degrees. 0 looks north from the south. */
  azimuth: number
  elevation: number
  distance: number
  lens: Lens
}

/** The lens near the ground: wider, and sharp most of the way. No shutter, whose smear would shake what moves along. */
export const ROAM_LENS: Lens = { focalLength: 35, tStop: 8, iso: 100, shutter: 0, diffusion: 0.12, exposure: 1.18, tilt: 0 }
/** Share of that lens's blur that shows: enough to set the character off from the distance, with the way ahead still clear. */
export const ROAM_BLUR = 0.1
/** The near plane, for the map and for close behind the character. */
export const NEAR = { map: 5, roam: 0.5 }

export function cameraRight(azimuth: number) {
  const a = THREE.MathUtils.degToRad(azimuth)
  return new THREE.Vector3(Math.cos(a), 0, -Math.sin(a))
}

export function readPose(camera: THREE.PerspectiveCamera, target: THREE.Vector3, lens: Lens): Pose {
  const offset = camera.position.clone().sub(target)
  const distance = offset.length()
  return {
    target: target.clone(),
    azimuth: THREE.MathUtils.radToDeg(Math.atan2(offset.x, offset.z)),
    elevation: THREE.MathUtils.radToDeg(Math.asin(offset.y / distance)),
    distance,
    lens: { ...lens },
  }
}

/** Unit vector from what is looked at towards the camera. */
export function towardsCamera(azimuth: number, elevation: number) {
  const az = THREE.MathUtils.degToRad(azimuth)
  const el = THREE.MathUtils.degToRad(elevation)
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
}

/** Height of the picture where the camera looks, in world units. */
export const spanOf = (distance: number, fov: number) => 2 * distance * Math.tan(THREE.MathUtils.degToRad(fov) / 2)

/** An azimuth, turned by whole rounds to lie within half a round of another. */
export const nearTurn = (azimuth: number, other: number) => other + THREE.MathUtils.euclideanModulo(azimuth - other + 180, 360) - 180

export function mixLens(a: Lens, b: Lens, t: number): Lens {
  const mix = (key: keyof Lens) => THREE.MathUtils.lerp(a[key], b[key], t)
  return {
    focalLength: mix('focalLength'),
    tStop: mix('tStop'),
    iso: mix('iso'),
    shutter: mix('shutter'),
    diffusion: mix('diffusion'),
    exposure: mix('exposure'),
    tilt: mix('tilt'),
  }
}

/** Changes the near plane, unless it is about right already. */
export function setNear(camera: THREE.PerspectiveCamera, near: number) {
  if (Math.abs(camera.near / near - 1) < 0.05) return
  camera.near = near
  camera.updateProjectionMatrix()
}

export function setFov(camera: THREE.PerspectiveCamera, fov: number) {
  if (Math.abs(camera.fov - fov) <= 1e-4) return
  camera.fov = fov
  camera.updateProjectionMatrix()
}
