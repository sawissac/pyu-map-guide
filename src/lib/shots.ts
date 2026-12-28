import type { Lens } from './lens'

export type ShotId = 'campus' | 'closeup' | 'above' | 'route' | 'flat'

/** What dragging does: turn the camera around the map, or slide along it. */
export type DragMode = 'rotate' | 'move'

export type Shot = {
  id: ShotId
  label: string
  lens: Lens
  /** Degrees around the set. 0 looks due north. */
  azimuth: number
  /** Degrees above the horizon. */
  elevation: number
}

export const SHOTS: Shot[] = [
  {
    id: 'campus',
    label: 'Whole campus',
    lens: { focalLength: 50, tStop: 4.5, iso: 200, shutter: 1 / 48, diffusion: 0.34, exposure: 1.16, tilt: 1 },
    azimuth: -26,
    elevation: 34,
  },
  {
    id: 'closeup',
    label: 'Close-up',
    lens: { focalLength: 85, tStop: 3.4, iso: 100, shutter: 1 / 48, diffusion: 0.32, exposure: 1.06, tilt: 0.8 },
    azimuth: -26,
    elevation: 36,
  },
  {
    id: 'above',
    label: 'From above',
    // Stopped down, so the whole map reads sharp.
    lens: { focalLength: 50, tStop: 11, iso: 100, shutter: 1 / 48, diffusion: 0.2, exposure: 1.42, tilt: 0 },
    azimuth: 0,
    elevation: 89.5,
  },
  {
    id: 'route',
    label: 'Route',
    // North up, like a paper map, but tipped enough to see the buildings stand. Sharp from end to end.
    lens: { focalLength: 50, tStop: 11, iso: 100, shutter: 1 / 48, diffusion: 0.24, exposure: 1.3, tilt: 0 },
    azimuth: 0,
    elevation: 56,
  },
  {
    id: 'flat',
    label: '2D map',
    // Straight down and north up, sharp all over, over the drawn map.
    // No film speed, so no grain over the drawing.
    lens: { focalLength: 50, tStop: 16, iso: 0, shutter: 0, diffusion: 0, exposure: 1, tilt: 0 },
    azimuth: 0,
    elevation: 89.5,
  },
]

export function getShot(id: ShotId): Shot {
  const shot = SHOTS.find((s) => s.id === id)
  if (!shot) throw new Error(`Unknown shot ${id}`)
  return shot
}

/** Azimuth the light rig is built around: the opening camera position. */
export const RIG_AZIMUTH = SHOTS[0].azimuth
