import type * as THREE from 'three'

/*
 * From afar, window bars, rails and mouldings are thinner than a pixel, yet they are most of a building's faces. Here
 * the faces of a mesh are put in order by the width of the thing they belong to, so that the thin ones can be left out.
 */

/** Widths, in world units, that thin things may be left out up to. The first leaves out nothing. */
export const TRIMS = [0, 0.05, 0.1, 0.17, 0.25]

/** Things narrower than this many pixels of the picture are too thin to see. */
const TOO_THIN = 0.75
/** How much closer the camera has to come before they are back, so that they do not flicker at the border. */
const HOLD = 0.88

/** Which of the TRIMS fits a picture that is `span` world units and `high` pixels high, coming from trim `now`. */
export function trimFor(span: number, high: number, now: number): number {
  const thin = (TOO_THIN * span) / Math.max(1, high)
  const fit = TRIMS.findLastIndex((width) => width <= thin)
  return fit < now && thin > TRIMS[now] * HOLD ? now : fit
}

export type Trimmed = {
  /** The corners of the mesh, three for each face, those of the widest things first. */
  order: Uint32Array
  /** How many of these to draw at each of the TRIMS. */
  kept: number[]
}

/** The corner at `i`, to a hundredth, as one number. Two may share one by chance, which only keeps more than needed. */
const cornerAt = (at: ArrayLike<number>, i: number) =>
  Math.imul(Math.round(at[i] * 100), 73856093) ^ Math.imul(Math.round(at[i + 1] * 100), 19349663) ^ Math.imul(Math.round(at[i + 2] * 100), 83492791)

/**
 * Sorts the faces of a mesh without an index. Faces that follow each other and touch make up one thing, as every bar and
 * pane is made in one go.
 */
export function sortByWidth(geometry: THREE.BufferGeometry): Trimmed {
  const at = geometry.getAttribute('position').array
  const things: { from: number; to: number; width: number }[] = []
  const corners = new Set<number>()
  let from = 0
  let area = 0
  /** Width of its largest face, measured across that face's longest side. */
  let across = 0
  let largest = 0
  const low = [0, 0, 0]
  const high = [0, 0, 0]
  const start = (i: number) => {
    corners.clear()
    from = i
    area = across = largest = 0
    low.fill(Infinity)
    high.fill(-Infinity)
  }
  const finish = (to: number) => {
    if (to === from) return
    const long = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2])
    // A pane is as wide as its face. A bar or a post has several narrow ones, which add up.
    things.push({ from: from / 3, to: to / 3, width: Math.max(across, area / (3 * Math.max(long, 1e-6))) })
  }
  start(0)
  for (let i = 0; i < at.length; i += 9) {
    const [a, b, c] = [cornerAt(at, i), cornerAt(at, i + 3), cornerAt(at, i + 6)]
    if (i > from && !corners.has(a) && !corners.has(b) && !corners.has(c)) {
      finish(i)
      start(i)
    }
    corners.add(a).add(b).add(c)
    const [ux, uy, uz] = [at[i + 3] - at[i], at[i + 4] - at[i + 1], at[i + 5] - at[i + 2]]
    const [vx, vy, vz] = [at[i + 6] - at[i], at[i + 7] - at[i + 1], at[i + 8] - at[i + 2]]
    const twice = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
    area += twice / 2
    if (twice > largest) {
      largest = twice
      across = twice / Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz))
    }
    for (let k = 0; k < 9; k++) {
      const axis = k % 3
      if (at[i + k] < low[axis]) low[axis] = at[i + k]
      if (at[i + k] > high[axis]) high[axis] = at[i + k]
    }
  }
  finish(at.length)

  things.sort((one, other) => other.width - one.width)
  const order = new Uint32Array(at.length / 3)
  const kept = TRIMS.map(() => order.length)
  let place = 0
  for (const { from: first, to, width } of things) {
    TRIMS.forEach((trim, i) => {
      if (width < trim && kept[i] === order.length) kept[i] = place
    })
    for (let corner = first; corner < to; corner++) order[place++] = corner
  }
  return { order, kept }
}
