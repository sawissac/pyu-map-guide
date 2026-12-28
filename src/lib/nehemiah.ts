import * as THREE from 'three'
import { NEHEMIAH } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, gable, outlineOf, type Point, type Roof } from './facade'
import { Model, V } from './model'

/*
 * The Nehemiah Building. What it is made of and how it looks is after pictures of its long front, of the corner behind
 * it and of its roof from above on Google Maps, which were looked at for reference only. The ends are a guess.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from `NEHEMIAH.centre`, and
 * heights in world units.
 */

const PX = 0.1
/** Height of the upper floor, of the top of its brick, and of the eaves. */
const FLOOR = 0.86
const BRICK_TOP = 1.74
const EAVES = 2.1
/** The eaves stand far out. */
const OVER = 0.8

const BRICK = new THREE.Color('#a75c3d')
const LOUVRE = new THREE.Color('#3d2a26')
const DARK = new THREE.Color('#2c2a29')
const BLUE = new THREE.Color('#2b5fa8')
const METAL = new THREE.Color('#77797a')

const MAIN_ROOF: Roof = { edge: eavesAround(outlineOf([-70, -38, -30, -4, 79, 36]), OVER), eaves: EAVES, slope: 0.34 }
const ROOFS = [MAIN_ROOF]

const SITE = new Site(NEHEMIAH)
export const nehemiahTop = (at: MapPoint) => SITE.top(ROOFS, at)

type Way = 'north' | 'east' | 'south' | 'west'
const OUT: Record<Way, Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/** One wall, between two points in reference pixels. */
const wall = (model: Model, [x0, z0]: Point, [x1, z1]: Point, way: Way, seed: number) =>
  new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], OUT[way], seed)

const spot = (x: number, y: number, z: number) => V(x * PX, y, z * PX)

const slab = (model: Model, [x0, z0, x1, z1]: number[], y0: number, y1: number, color: THREE.Color) =>
  model.slab(outlineOf([x0, z0, x1, z1]), y0, y1, color)

/** A row of windows in white frames. */
function windows(side: Side, u: number, count: number, wide: number, y0: number, y1: number) {
  const start = u - (count * wide) / 2
  side.block(start - 0.04, start + count * wide + 0.04, y0 - 0.04, y1 + 0.04, -0.02, 0.025, PAINT.white)
  for (let i = 0; i < count; i++) side.glass(start + i * wide + 0.025, start + (i + 1) * wide - 0.025, y0, y1, 0.03, 1)
}

/** The upper storey of a wall: red brick under a white beam, and dark louvres up to the eaves. */
function upper(side: Side) {
  const { half } = side
  side.panel(-half, half, FLOOR, BRICK_TOP, 0, BRICK)
  side.block(-half, half, BRICK_TOP, BRICK_TOP + 0.1, 0, 0.06, PAINT.white)
  side.panel(-half, half, BRICK_TOP + 0.1, EAVES, 0, LOUVRE)
  for (let u = -half + 0.2; u < half; u += 0.34) side.panel(u - 0.012, u + 0.012, BRICK_TOP + 0.1, EAVES, 0.012, DARK)
  side.block(-half, half, FLOOR - 0.14, FLOOR, 0, 0.06, PAINT.white)
}

/** White square pillars that divide a wall into bays. */
function pillars(side: Side, bays: number) {
  const width = (side.half * 2) / bays
  for (let i = 0; i <= bays; i++) side.block(-side.half + i * width - 0.06, -side.half + i * width + 0.06, 0, EAVES, 0, 0.11, PAINT.white)
}

/** The long front to the south, in six bays: rooms at both ends, and a way through under the middle. */
function front(model: Model) {
  const side = wall(model, [79, 36], [-70, 36], 'south', 701)
  const { half } = side
  const width = (half * 2) / 6
  upper(side)
  for (let i = 0; i < 6; i++) {
    // Counted from the west, which is on the left as seen from the road.
    const u = half - (i + 0.5) * width
    const span = width / 2 - 0.08
    if (i === 2) windows(side, u, 2, 0.34, FLOOR + 0.34, FLOOR + 0.78)
    else {
      side.panel(u - 0.78, u + 0.78, FLOOR, FLOOR + 0.32, 0.015, PAINT.white)
      windows(side, u, 4, 0.37, FLOOR + 0.37, FLOOR + 0.78)
    }
    if (i >= 1 && i <= 3) {
      // Open: a deep shaded bay, as wide as the space between the pillars.
      side.panel(u - width / 2, u + width / 2, 0, FLOOR - 0.14, -1.1, DARK)
      for (const s of [-1, 1]) side.end(u + (s * width) / 2, 0, FLOOR - 0.14, -1.1, 0, -s, PAINT.shade)
      side.level(u - width / 2, u + width / 2, 0.03, -1.1, 0.06, 'above', PAINT.coping)
      side.level(u - width / 2, u + width / 2, FLOOR - 0.14, -1.1, 0, 'below', PAINT.shade)
    } else {
      side.panel(u - width / 2, u + width / 2, 0, FLOOR - 0.14, 0, PAINT.white)
      side.glass(u - span + 0.1, u + span - 0.1, 0.16, FLOOR - 0.24, 0.015, i === 0 ? 4 : 6)
    }
  }
  pillars(side, 6)
  // The name boards, and the outside parts of the air conditioners.
  const board = (i: number, w: number, color: THREE.Color) => {
    const u = half - (i + 0.5) * width
    side.block(u - w, u + w, FLOOR - 0.13, FLOOR - 0.01, 0.05, 0.09, color)
  }
  board(0, 0.6, DARK)
  board(3, 0.38, BLUE)
  board(4, 0.22, BLUE)
  for (const u of [0.55, 0.9]) side.machine(half - 4.5 * width + u, FLOOR - 0.34, 0)
}

/** The two ends, and the side of the low wing that looks west. */
function ends(model: Model) {
  for (const [from, to, way, bays] of [
    [[-70, -38], [-70, 36], 'west', 3],
    [[79, 36], [79, -4], 'east', 2],
    [[-30, -38], [-70, -38], 'north', 2],
  ] as [Point, Point, Way, number][]) {
    const side = wall(model, from, to, way, 702)
    const width = (side.half * 2) / bays
    upper(side)
    side.panel(-side.half, side.half, 0, FLOOR - 0.14, 0, PAINT.white)
    for (let i = 0; i < bays; i++) {
      const u = -side.half + (i + 0.5) * width
      windows(side, u, 3, 0.34, FLOOR + 0.34, FLOOR + 0.76)
      windows(side, u, 2, 0.34, 0.24, 0.6)
    }
    pillars(side, bays)
  }
}

/** The back of the long wing: a grey door and a blue board, more windows further on, and the wooden stair. */
function back(model: Model) {
  const side = wall(model, [-30, -4], [79, -4], 'north', 703)
  upper(side)
  side.panel(-side.half, side.half, 0, FLOOR - 0.14, 0, PAINT.white)
  const at = (x: number) => side.near([x * PX, -4 * PX])
  side.panel(at(11), at(17), 0, 0.64, 0.015, METAL)
  side.block(at(7), at(22), 0.68, 0.79, 0, 0.03, BLUE)
  for (const x of [40, 56, 70]) windows(side, at(x), 3, 0.34, FLOOR + 0.34, FLOOR + 0.76)
  for (const x of [46, 66]) windows(side, at(x), 3, 0.34, 0.24, 0.6)
  for (const x of [30, 79]) side.block(at(x) - 0.06, at(x) + 0.06, 0, EAVES, 0, 0.1, PAINT.white)

  // The stair climbs towards the corner, up to the balcony.
  const [foot, head, near, far] = [6, -20, -11, -6]
  for (const z of [near, far]) {
    model.beam(spot(foot, 0.04, z), spot(head, FLOOR - 0.04, z), 0.05, 0.11, PAINT.door)
    model.beam(spot(foot, 0.36, z), spot(head, FLOOR + 0.3, z), 0.03, 0.04, PAINT.door)
    for (const t of [0, 0.33, 0.66, 1]) {
      const x = THREE.MathUtils.lerp(foot, head, t)
      const y = THREE.MathUtils.lerp(0.04, FLOOR - 0.04, t)
      model.beam(spot(x, y, z), spot(x, y + 0.34, z), 0.035, 0.035, PAINT.door, V(1, 0, 0))
    }
  }
  for (let k = 1; k <= 9; k++) {
    const x = foot + ((head - foot) * k) / 10
    const y = (FLOOR * k) / 10
    model.beam(spot(x, y, near), spot(x, y, far), 0.14, 0.03, PAINT.door)
  }
  // A water tank stands in the corner.
  model.column(-2.5, -0.75, 0, 0.62, 0.2, PAINT.stucco)
}

/** The side of the low wing that looks into the corner: a balcony with white rails over an open ground floor. */
function balcony(model: Model) {
  const side = wall(model, [-30, -38], [-30, -4], 'east', 704)
  const { half } = side
  upper(side)
  side.panel(-half, half, 0, FLOOR - 0.14, -0.012, DARK)
  for (const u of [-half / 2, half / 3]) windows(side, u, 3, 0.34, FLOOR + 0.3, FLOOR + 0.76)

  const [west, east, north, south] = [-30, -21, -38, -4]
  slab(model, [west, north, east, south], FLOOR - 0.18, FLOOR, PAINT.white)
  for (const y of [FLOOR + 0.12, FLOOR + 0.34]) model.beam(spot(east, y, north), spot(east, y, south - 6), 0.07, 0.1, PAINT.white)
  for (let z = north; z <= south - 6; z += 9.3) {
    model.post(east * PX, z * PX, FLOOR, FLOOR + 0.48, 0.11, PAINT.white)
    model.post(east * PX - 0.04, z * PX, 0, FLOOR - 0.18, 0.12, PAINT.white)
  }
  // The brick pier at the far end.
  slab(model, [-30, -41, -22, -37], 0, FLOOR, PAINT.white)
  slab(model, [-30, -41, -22, -37], FLOOR, EAVES, BRICK)
}

/** The whole building. `id` is what the shader highlights it by. */
export function createNehemiah(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(NEHEMIAH.turn)
  front(model)
  ends(model)
  back(model)
  balcony(model)
  // The little gable on the north end of the roof.
  gable(wall(model, [-30, -38], [-70, -38], 'north', 705), 0, MAIN_ROOF, tiles, { half: 0.62, d: -0.25, up: 0, overhang: OVER, color: LOUVRE })
  // The dark underside and edge of the deep eaves.
  boards(model, MAIN_ROOF, LOUVRE, 0.08)
  return SITE.finish(model, ROOFS, tiles, id)
}
