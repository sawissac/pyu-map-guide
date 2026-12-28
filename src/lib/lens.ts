import * as THREE from 'three'

/** Full-frame gate width, in millimetres. */
const GATE_WIDTH = 36
/** The set is imagined as a tabletop model about 55 cm wide. */
export const MM_PER_UNIT = 2.75
/** Below this aspect ratio the lens keeps its height and the camera backs off instead. */
const MIN_GATE_ASPECT = 1.6

export type Lens = {
  focalLength: number
  tStop: number
  iso: number
  /** Shutter time in seconds. */
  shutter: number
  /** Strength of the soft-focus filter, 0 to 1. */
  diffusion: number
  /** Print brightness. */
  exposure: number
  /** How far the focal plane swings from facing the lens (0) to standing upright (1). */
  tilt: number
}

export function verticalFov(focalLength: number, aspect: number): number {
  const gateAspect = Math.max(aspect, MIN_GATE_ASPECT)
  return THREE.MathUtils.radToDeg(2 * Math.atan(GATE_WIDTH / 2 / focalLength / gateAspect))
}

/** Widest shape of picture, width over height, that the blur grows with. About a phone held upright. */
const BLUR_ASPECT = 0.5

/**
 * Picture width the blur is measured by, in pixels. Blur that grew with the full width of a wide screen would leave
 * only a thin sharp band across it, so every screen gets as much for its height as a phone does.
 */
export function blurWidth(widthPx: number, heightPx: number): number {
  return Math.min(widthPx, heightPx * BLUR_ASPECT)
}

/**
 * Thin-lens blur-disc radius, in pixels, for a point infinitely far behind the
 * subject. The shader scales it by (depth - focus) / depth.
 */
export function blurScale(lens: Lens, focusDistance: number, widthPx: number): number {
  const f = lens.focalLength
  const subject = Math.max(focusDistance * MM_PER_UNIT, f * 2.2)
  const discMm = (f * f) / (lens.tStop * (subject - f))
  return ((discMm / GATE_WIDTH) * widthPx) / 2
}

/** Most blur allowed on the nearest and farthest wall of a picked building, as a share of the picture width. */
const WALL_BLUR = 0.004

/** Stops the lens down until a subject reaching `halfDepth` in front of and behind the focus reads clearly. */
export function stopDownFor(lens: Lens, focusDistance: number, halfDepth: number): Lens {
  const blur = blurScale(lens, focusDistance, 1) * (halfDepth / focusDistance)
  return { ...lens, tStop: lens.tStop * Math.max(1, blur / WALL_BLUR) }
}

/** Keeps the blur of a subject's walls as it is when the camera comes `closer` times as near. It grows with the square. */
export function stopDownBy(lens: Lens, closer: number): Lens {
  return { ...lens, tStop: lens.tStop * closer * closer }
}
