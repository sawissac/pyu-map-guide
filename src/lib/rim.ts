import { WORLD_D, WORLD_W, mapOutline, toWorld } from './space'

/*
 * The rim of the slab the campus is modelled on, which is rounded off at the top. What runs off the map, such as a
 * road, is cut along it and bends down over it. All in world units.
 */

type Spot = [x: number, z: number]

/** How far in from the edge of the map the slab starts to round off, and how far down that goes. */
export const RIM = 0.5
/** Pieces the round is made of, from its top to its side. */
export const RIM_PIECES = 3

/** Each side of the outline, as the direction that leads off the map and how far out that way the side is. */
const SIDES = mapOutline().map((corner, i, outline) => {
  const [[ax, az], [bx, bz]] = [toWorld(corner), toWorld(outline[(i + 1) % outline.length])]
  const long = Math.hypot(bx - ax, bz - az)
  const [x, z] = [(bz - az) / long, (ax - bx) / long]
  return { x, z, far: ax * x + az * z }
})

/** The turns of the round where two of its pieces meet, from flat to upright, and how far in from the edge each is. */
const TURNS = Array.from({ length: RIM_PIECES + 1 }, (_, i) => (Math.PI / 2) * (i / RIM_PIECES))
const INSETS = TURNS.map((turn) => RIM * (1 - Math.sin(turn)))

/** How far in from the edge nothing is near the rim any more, not even at a rounded corner. */
const WELL_IN = 13
/** Whether a spot is so far in that the rim is of no matter. Nearly all are, so this is asked first. */
const wellIn = ([x, z]: Spot) => Math.abs(x) < WORLD_W / 2 - WELL_IN && Math.abs(z) < WORLD_D / 2 - WELL_IN

/** How far in from one side a spot is. */
const from = (side: (typeof SIDES)[number], [x, z]: Spot) => side.far - side.x * x - side.z * z

/** How far in from the edge of the map a spot is, and the way off the map from there. Below 0 it is not on the map. */
function nearestSide(spot: Spot) {
  let best = SIDES[0]
  let inside = Infinity
  for (const side of SIDES) {
    const gap = from(side, spot)
    if (gap < inside) [inside, best] = [gap, side]
  }
  return { inside, side: best }
}

/** How far in from the edge of the map a spot is. Below 0 it is not on the map. */
export const insideRim = (x: number, z: number) => nearestSide([x, z]).inside

/** Cuts a polygon in two: the part of it where `value`, which is linear, is over 0, and the rest. */
function cut(polygon: Spot[], value: (spot: Spot) => number): [inner: Spot[], outer: Spot[]] {
  const inner: Spot[] = []
  const outer: Spot[] = []
  polygon.forEach((here, i) => {
    const next = polygon[(i + 1) % polygon.length]
    const [a, b] = [value(here), value(next)]
    if (a >= 0) inner.push(here)
    if (a <= 0) outer.push(here)
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
      const t = a / (a - b)
      const spot: Spot = [here[0] + (next[0] - here[0]) * t, here[1] + (next[1] - here[1]) * t]
      inner.push(spot)
      outer.push(spot)
    }
  })
  return [inner, outer]
}

/**
 * Cuts a convex polygon, or a line of two points, along the rim and wherever the round bends. What is not on the map is
 * left out.
 */
export function cutAlongRim(shape: Spot[]): Spot[][] {
  if (shape.every((spot) => wellIn(spot) || nearestSide(spot).inside >= RIM)) return [shape]
  const least = Math.min(shape.length, 3)
  const found: Spot[][] = []
  const keep = (piece: Spot[]) => {
    if (piece.length >= least) found.push(piece)
  }
  let flat = shape
  const round: Spot[][] = []
  for (const side of SIDES) {
    if (flat.length < least) break
    const [inner, outer] = cut(flat, (spot) => from(side, spot) - RIM)
    if (outer.length >= least) round.push(outer)
    flat = inner
  }
  keep(flat)
  for (const piece of round) {
    SIDES.forEach((side, i) => {
      // The part on the round of this side, and nearer to it than to the ones next to it.
      let [, rest] = cut(piece, (spot) => from(side, spot) - RIM)
      for (const other of [SIDES[(i + SIDES.length - 1) % SIDES.length], SIDES[(i + 1) % SIDES.length]]) {
        if (rest.length >= least) [rest] = cut(rest, (spot) => from(other, spot) - from(side, spot))
      }
      for (const inset of INSETS.slice(1)) {
        if (rest.length < least) break
        const [inner, outer] = cut(rest, (spot) => from(side, spot) - inset)
        keep(inner)
        rest = outer
      }
    })
  }
  return found
}

/**
 * Where something `lift` above the lawn lies at a spot, and which way is up for it there. On the round of the rim it
 * bends down with the slab, and closes against its side.
 */
export function overRim(spot: Spot, lift: number): { at: [x: number, y: number, z: number]; up: [x: number, y: number, z: number] } {
  const { inside, side } = wellIn(spot) ? { inside: WELL_IN, side: SIDES[0] } : nearestSide(spot)
  if (inside >= RIM - 1e-6) return { at: [spot[0], lift, spot[1]], up: [0, 1, 0] }
  const out = Math.min(1, 1 - inside / RIM)
  const turn = Math.asin(out)
  const down = Math.cos(turn)
  const high = lift * Math.min(1, down * 2)
  return {
    at: [spot[0] + side.x * out * high, RIM * (down - 1) + down * high, spot[1] + side.z * out * high],
    up: [side.x * out, down, side.z * out],
  }
}
