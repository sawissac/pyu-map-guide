import * as THREE from 'three'
import { PRESIDENT } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, same, shed, type Roof, type Sign } from './facade'
import { Model, V } from './model'

/*
 * The Office of the President, the Patomgarn Building. The west side with its entrance is after photographs by
 * Ryomaandres on Wikimedia Commons, "Payap University 58.jpg", "61.jpg" and "62.jpg", CC BY-SA 4.0. The other sides are
 * a guess: the same brick and columns all the way around.
 *
 * x runs to the east and z to the south, but for a slight turn. In world units, measured from `PRESIDENT.centre`.
 */

/** Underside of the upper storey, which stands out over the one below, and the bands on it from there up. */
const SLAB = 1.42
const BANDS = { beam: 1.62, brick: 1.92, white: 2.12, glass: 2.78, eaves: 3.1 }
/** How far the ground floor is set back. */
const DEEP = -0.36
const BAY = 1.95
const FLOOR = 0.28

/** On the west side, from the north: windows, the wall with the name on it, and the way in. */
const WEST = -4.8
const NAME: [number, number] = [-6.4, -3.7]
const ENTRANCE: [number, number] = [-3.7, -1]

const ROOF: Roof = { edge: eavesAround(new Site(PRESIDENT).corners, 0.75), eaves: BANDS.eaves, slope: 0.42 }
const SITE = new Site(PRESIDENT)
export const presidentTop = (at: MapPoint) => SITE.top([ROOF], at)

export const PRESIDENT_SIGNS: Sign[] = [
  {
    at: SITE.point(WEST - DEEP - 0.03, 0.72, (NAME[0] + NAME[1]) / 2 + 0.1),
    wide: 2.1,
    high: 0.5,
    turn: SITE.facing(-1, 0),
    ink: '#f3efe6',
    lines: [
      { text: 'สำนักงานอธิการบดี', size: 0.44, y: 0.3 },
      { text: 'OFFICE OF THE PRESIDENT', size: 0.3, y: 0.76 },
    ],
  },
]

/** Between two places on a side. `ground` is what the ground floor is made of there. */
function bays(side: Side, u0: number, u1: number, ground: 'brick' | 'windows' | 'mixed' | 'open') {
  const count = Math.max(1, Math.round((u1 - u0) / BAY))
  const width = (u1 - u0) / count
  // The floors meet at the corners, further in below than above.
  const inset = (u: number, end: -1 | 1) => (same(u, end * side.half) ? u + (side.corners[end < 0 ? 0 : 1] ? DEEP : -DEEP) * end : u)
  const [g0, g1] = [inset(u0, -1), inset(u1, 1)]
  const on = 0.012

  if (ground !== 'open') {
    side.panel(g0, g1, 0, SLAB, DEEP, PAINT.white)
    side.block(g0, g1, 0, 0.16, DEEP, DEEP + 0.05, PAINT.plinth)
  }
  side.level(u0, u1, SLAB, DEEP - 0.1, 0, 'below', PAINT.shade)
  side.block(u0, u1, SLAB, BANDS.beam, -0.05, 0.04, PAINT.white)
  side.panel(u0, u1, BANDS.beam, BANDS.eaves, 0, PAINT.brick)
  side.panel(u0, u1, BANDS.brick, BANDS.white, on, PAINT.white)

  for (let i = 0; i < count; i++) {
    const [a, b] = [u0 + i * width, u0 + (i + 1) * width]
    const [ga, gb] = [i === 0 ? g0 : a, i === count - 1 ? g1 : b]
    if (ground === 'brick' || (ground === 'mixed' && i % 2 === 0)) side.panel(ga, gb, 0.16, SLAB, DEEP + on, PAINT.brick)
    else if (ground !== 'open') {
      // A white grille below, and dark slats above it.
      side.glass(a + 0.2, b - 0.2, 0.36, 0.76, DEEP + on, 6, 2)
      side.panel(a + 0.1, b - 0.1, 0.84, SLAB, DEEP + on, PAINT.timber)
      for (let k = 0; k < 4; k++) side.block(a + 0.1, b - 0.1, 0.9 + k * 0.13, 0.94 + k * 0.13, DEEP, DEEP + 0.05, PAINT.door)
    }
    side.glass(a + 0.26, b - 0.26, BANDS.white, BANDS.glass, on, Math.max(3, Math.round((width - 0.5) / 0.3)), 2)
    // The ends of the beams that carry the upper floor.
    for (const u of [a + width * 0.25, b - width * 0.25]) side.block(u - 0.06, u + 0.06, SLAB - 0.08, BANDS.brick - 0.06, -0.05, 0.1, PAINT.white)
  }
  for (let i = 0; i <= count; i++) {
    const u = u0 + i * width
    const end = i === 0 ? -1 : i === count ? 1 : 0
    const atCorner = end !== 0 && same(u, end * side.half)
    // One column where two stretches or two sides meet, and none in a nook.
    if (atCorner ? end > 0 || !side.corners[0] : end < 0) continue
    const inwards = atCorner ? 0.16 : 0
    side.column(u + inwards, 0, SLAB, -0.16, 0.09, PAINT.white)
    side.block(u + inwards - 0.07, u + inwards + 0.07, BANDS.white, BANDS.eaves, 0, 0.06, PAINT.brick)
  }
}

/** Two roofs one below the other that slope down over the drive, on four round columns. */
function canopy(model: Model, tiles: THREE.Color) {
  const [north, south] = [-3.62, -0.58]
  const tiers = [
    { from: WEST + 0.1, to: -6.25, high: 2.3, low: 1.86, more: 0 },
    { from: -5.95, to: -7.6, high: 1.78, low: 1.3, more: 0.14 },
  ]
  for (const { from, to, high, low, more } of tiers) {
    const [z0, z1] = [north - more, south + more]
    shed(model, [[from, z0], [from, z1]], [[to, z0], [to, z1]], [high, low], tiles)
  }
  for (const z of [north + 0.45, south - 0.45]) {
    model.column(-5.72, z, 0, 1.86, 0.12, PAINT.white)
    model.column(-7.2, z, 0, 1.28, 0.14, PAINT.white)
    model.beam(V(WEST, 1.72, z), V(-7.3, 1.2, z), 0.08, 0.1, PAINT.timber)
  }
}

/** The way in, behind the columns: a landing with steps, and a dark hall. */
function entrance(model: Model, side: Side) {
  const [corner, to] = ENTRANCE.map((z) => side.near([WEST, z])).sort((a, b) => a - b)
  // The wall around the corner is set back as well.
  const from = corner - DEEP
  const back = -1.5
  side.panel(from, to, 0, SLAB, back, PAINT.coping)
  side.glass(from + 0.3, to - 0.3, FLOOR, 1.1, back + 0.02, 6, 1)
  side.end(from, 0, SLAB, back, DEEP + 0.02, 1, PAINT.brick)
  side.end(to, 0, SLAB, back, DEEP + 0.02, -1, PAINT.brick)
  side.level(from, to, SLAB - 0.01, back, DEEP, 'below', PAINT.timber)
  side.level(from, to, FLOOR, back, 0, 'above', PAINT.paving)
  for (let k = 0; k < 4; k++) side.block(from + 0.15, to - 0.15, -0.05, FLOOR - k * 0.07, -0.4, k * 0.14 + 0.06, k % 2 ? PAINT.step : PAINT.paving)
  model.column(WEST + 0.2, ENTRANCE[0] + 0.12, 0, SLAB, 0.09, PAINT.white)
}

/** The whole building. `id` is what the shader highlights it by. */
export function createPresident(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(PRESIDENT.turn)
  SITE.corners.forEach(([x], i) => {
    const [nx] = SITE.corners[(i + 1) % SITE.corners.length]
    const side = SITE.side(model, i, 130 + i)
    if (!same(x, nx) || !same(x, WEST)) return bays(side, -side.half, side.half, 'mixed')
    const [a, b] = NAME.map((z) => side.near([WEST, z])).sort((p, q) => p - q)
    // The west side runs from south to north.
    bays(side, -side.half, a, 'open')
    bays(side, a, b, 'brick')
    bays(side, b, side.half, 'windows')
    entrance(model, side)
  })
  canopy(model, tiles)
  boards(model, ROOF, PAINT.timber, 0.12)
  return SITE.finish(model, [ROOF], tiles, id)
}
