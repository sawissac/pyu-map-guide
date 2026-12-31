import * as THREE from 'three'
import { V_RESIDENCE_NORTH, V_RESIDENCE_SOUTH } from '../data/campus'
import type { MapPoint, Plot } from '../data/types'
import { PAINT, Side, Site, outlineOf, type Sign } from './facade'
import { Model, V } from './model'
import { SURFACE } from './roofGeometry'
import { drum, rail } from './vCommunity'

/*
 * V Residence: two blocks of flats, six floors over open parking. Both ends are clad in grooved boards with a pale strip
 * for the stairs. The long sides stand out from them, with windows in pairs around narrow balconies behind timber slats,
 * and terraces on the top two floors. The middle is higher and has a roof of its own. After photographs, street view and
 * the view from above on Google Maps, looked at for reference only.
 *
 * x runs to the east and z to the south, but for a turn. Everything is in world units from the centre of each plot.
 */

const color = (hex: string) => new THREE.Color(hex)

const CREAM = color('#fbf7ee')
const TAUPE = color('#cbc3c5')
const GROOVE = color('#a59c9e')
const TEAL = color('#93cfd0')
const RECESS = color('#6a5650')
const SLAT = color('#a9704f')
const GREY = color('#6d6e70')
const GUTTER = color('#5d5344')
const DECK = color('#a39c88')
const SHEETS = [color('#e2dac8'), color('#d8cfbc')]
const TANK = color('#5c6a80')
const PAVERS = color('#b3aca0')

const GROUND = 0.85
const FLOOR = 0.72
const FLOORS = 6
const TOP = GROUND + FLOOR * FLOORS
/** Top of the walls of the middle part. */
const HIGH = TOP + 0.7
/** The floors from here on have terraces instead of rooms at the outer corners. */
const TERRACES = 4

/** How far the ends of the building lie from its middle, and its long sides. */
const [LONG, WIDE] = [4, 2.1]
/** How far the long sides stand out from the walls behind them. */
const BACK = 0.48
/** Where the higher middle part begins and ends. */
const [WEST, EAST] = [-2.55, 2.1]
const MIDDLE = (WEST + EAST) / 2

const base = (floor: number) => GROUND + floor * FLOOR

/** A window in white bars that stands out from the wall, four panes across, with low ones above and below. */
function bay(side: Side, u0: number, u1: number, y0: number, y1: number, d: number, seed: number, across = 4) {
  const { model } = side
  const out = side.at(0, 0, 1).sub(side.at(0, 0, 0))
  side.block(u0, u1, y0, y1, d, d + 0.09, TEAL)
  const front = d + 0.1
  model.flat([side.at(u0, y0, front), side.at(u1, y0, front), side.at(u1, y1, front), side.at(u0, y1, front)], out, TEAL, [SURFACE.pane, seed, Math.round(u0 * 100)])
  const bar = 0.015
  for (let i = 0; i <= across; i++) {
    const u = THREE.MathUtils.lerp(u0 + bar, u1 - bar, i / across)
    side.panel(u - bar, u + bar, y0, y1, front + 0.012, PAINT.white)
  }
  for (const share of [0, 0.24, 0.78, 1]) {
    const y = THREE.MathUtils.lerp(y0 + bar, y1 - bar, share)
    side.panel(u0, u1, y - bar, y + bar, front + 0.012, PAINT.white)
  }
}

/** One of the two long sides. `x` is turned into a place along it by `on`. */
function longSide(side: Side, seed: number) {
  const { model } = side
  const z = side.at(0, 0, 0).z
  const on = (a: number, b: number): [number, number] => {
    const [u, v] = [side.near([a, z]), side.near([b, z])]
    return u < v ? [u, v] : [v, u]
  }
  /** A block between two places along the building. */
  const block = (a: number, b: number, y0: number, y1: number, d0: number, d1: number, paint: THREE.Color) => side.block(...on(a, b), y0, y1, d0, d1, paint)
  let windows = 0

  /** Rooms behind each other from the ground up, with a window, a sill and the edge of the floor on every one. */
  const rooms = (a: number, b: number, floors: number, tall = false) => {
    block(a, b, GROUND, base(Math.min(3, floors)), -BACK, 0, TAUPE)
    if (floors > 3) block(a, b, base(3), tall ? HIGH : base(floors), -BACK, 0, CREAM)
    const [u0, u1] = on(a, b)
    for (let floor = 0; floor < floors; floor++) {
      const y = base(floor)
      const last = tall && floor === FLOORS - 1
      bay(side, u0 + 0.05, u1 - 0.05, y + (last ? 0.1 : 0.18), y + (last ? 1 : 0.67), 0, seed + windows++)
      side.block(u0 - 0.01, u1 + 0.01, y - 0.03, y + 0.05, 0, 0.15, CREAM)
    }
  }

  /** The balconies between two windows. The slats stop where the terraces begin. */
  const balconies = (a: number, b: number, floors: number) => {
    const [u0, u1] = on(a, b)
    const mid = (u0 + u1) / 2
    for (let floor = 0; floor < floors; floor++) {
      const y = base(floor)
      const low = floor < TERRACES
      side.panel(u0, u1, y, y + FLOOR, -BACK + 0.02, low ? RECESS : CREAM)
      side.glass(u0 + 0.04, mid - 0.04, y + 0.03, y + 0.52, -BACK + 0.035, 1)
      side.block(u0, u1, y - 0.03, y + 0.03, -BACK, -0.02, low ? TAUPE : CREAM)
      if (low) {
        for (let i = 0; i < 5; i++) side.block(u0, u1, y + 0.05 + i * 0.05, y + 0.08 + i * 0.05, -0.03, 0.02, SLAT)
        side.machine(floor % 2 ? u0 + 0.13 : u1 - 0.13, y + 0.42, -BACK + 0.02)
      } else rail(model, side.at(u0, y + 0.03, -0.05), side.at(u1, y + 0.03, -0.05), 0.24, PAINT.white)
    }
    side.block(mid - 0.025, mid + 0.025, GROUND, base(TERRACES), -0.06, 0.05, SLAT)
  }

  // The middle: twice a pair of windows around balconies, with high windows at the top.
  for (const [a, b] of [[WEST, MIDDLE], [MIDDLE, EAST]]) {
    const gap = (b - a) * 0.12
    const half = (a + b) / 2
    rooms(a, half - gap, FLOORS, true)
    rooms(half + gap, b, FLOORS, true)
    balconies(half - gap, half + gap, FLOORS)
  }
  // A dark frame around its top floors.
  block(WEST, EAST, base(5) + 1.03, base(5) + 1.09, 0, 0.12, GREY)
  for (const x of [WEST, EAST - 0.06]) block(x, x + 0.06, base(5), base(5) + 1.09, 0, 0.12, GREY)

  // The wings: the room beside the middle goes all the way up, and the outer one makes way for terraces.
  for (const [inner, outer] of [[WEST, -LONG + 0.12], [EAST, LONG - 0.12]]) {
    const width = outer - inner
    const [a, b] = [inner + width * 0.36, inner + width * 0.62]
    rooms(inner, a, FLOORS)
    balconies(a, b, TERRACES)
    rooms(b, outer, TERRACES)
    const [u0, u1] = on(a, outer)
    side.panel(u0, u1, base(TERRACES), TOP, -BACK, CREAM)
    for (let floor = TERRACES; floor < FLOORS; floor++) {
      const y = base(floor)
      const edge = floor === TERRACES ? 0.14 : 0
      side.block(u0, u1, y - 0.03, y + 0.07, -BACK, edge, CREAM)
      rail(model, side.at(u0, y + 0.07, edge - 0.05), side.at(u1, y + 0.07, edge - 0.05), 0.24, PAINT.white)
      const end = side.near([outer, z])
      rail(model, side.at(end, y + 0.07, -BACK), side.at(end, y + 0.07, edge - 0.05), 0.24, PAINT.white)
      bay(side, u0 + 0.12, u1 - 0.3, y + 0.09, y + 0.62, -BACK - 0.07, seed + 80 + windows++, 3)
    }
  }
  // Timber slats over the terrace in the west.
  for (let i = 0; i < 6; i++) block(-LONG + 0.1, WEST - 0.5, TOP - 0.14, TOP - 0.09, -BACK + 0.04 + i * 0.1, -BACK + 0.08 + i * 0.1, SLAT)

  // Pale uprights between the parts, and a deep frame around the lowest two floors in the west.
  const corner = -LONG + 0.03
  for (const x of [WEST, MIDDLE, EAST]) block(x - 0.05, x + 0.05, GROUND, base(TERRACES) + 0.07, 0, 0.21, CREAM)
  for (const x of [corner, WEST - 0.06]) block(x, x + 0.12, GROUND, base(2), 0, 0.32, CREAM)
  block(corner, WEST + 0.06, base(2) - 0.05, base(2) + 0.08, 0, 0.32, CREAM)
  block(corner, WEST + 0.06, GROUND - 0.1, GROUND + 0.05, 0, 0.32, CREAM)
  // The edge of the lowest floor.
  block(-LONG + 0.12, LONG - 0.12, GROUND - 0.1, GROUND, -BACK, 0.17, CREAM)
}

/** One of the two ends. */
function gableEnd(side: Side, seed: number) {
  const half = WIDE - BACK
  side.panel(-half, half, GROUND - 0.1, TOP, 0, TAUPE)
  side.level(-half, half, GROUND - 0.1, -0.2, 0, 'below', TAUPE)
  for (const s of [-1, 1]) side.end(s * half, GROUND - 0.1, TOP, -0.5, 0, s, TAUPE)
  const strip = 0.23
  for (let u = -half + 0.09; u < half; u += 0.09) if (Math.abs(u) > strip) side.panel(u - 0.008, u + 0.008, GROUND - 0.1, TOP, 0.01, GROOVE)
  side.panel(-strip, strip, GROUND - 0.1, TOP, 0.012, CREAM)
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = base(floor)
    // The stairs.
    bay(side, -0.16, 0.16, y + 0.16, y + 0.58, -0.075, seed + floor, 2)
    for (const s of [-1, 1]) {
      if (floor === FLOORS - 1) {
        bay(side, s * 0.7 - 0.23, s * 0.7 + 0.23, y + 0.12, y + 0.54, -0.075, seed + 20 + floor * 2 + s, 3)
        continue
      }
      const [u0, u1] = [s * 0.98 - 0.35, s * 0.98 + 0.35]
      side.block(u0, u1, y - 0.02, y + 0.17, 0, 0.13, floor < 3 ? TAUPE : CREAM)
      side.block(u0 - 0.03, u1 + 0.03, y - 0.05, y + 0.03, 0, 0.18, CREAM)
      bay(side, u0, u1, y + 0.17, y + 0.67, 0.04, seed + 40 + floor * 2 + s)
    }
  }
  side.block(-1.37, -0.59, base(5) - 0.05, base(5) + 0.03, 0, 0.18, CREAM)
  side.block(0.59, 1.37, base(5) - 0.05, base(5) + 0.03, 0, 0.18, CREAM)
  // Thin white uprights, here and there beside the windows.
  for (const s of [-1, 1]) {
    for (const [u, from, to] of [[1.48, 0.6, 2.1], [0.5, 0, 1.5], [0.5, 2.6, 4.3], [1.48, 3, 4.4], [1.42, 5.05, 6], [1.06, 5.05, 6]]) {
      side.block(s * u - 0.022, s * u + 0.022, base(from), base(to), 0, 0.05, PAINT.white)
    }
    // The long sides seen from here: the edge of each floor.
    const [u0, u1] = s < 0 ? [-WIDE, -half] : [half, WIDE]
    for (let floor = 0; floor < TERRACES; floor++) side.block(u0, u1, base(floor) - 0.03, base(floor) + 0.07, -0.12, -0.05, CREAM)
  }
}

/** A flat box over a rectangle, closed below. */
function plate(model: Model, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, paint: THREE.Color) {
  const outline = outlineOf([x0, z0, x1, z1].map((v) => v * 10))
  model.slab(outline, y0, y1, paint)
  model.level(outline, y0, 'below', paint)
}

/** The roofs. `tanks` says on which side of the east wing the water tanks stand: -1 for the north. */
function roofs(model: Model, tanks: number) {
  const [out, over] = [0.3, 0.2]
  for (const [x0, x1] of [[-LONG - out, WEST], [EAST, LONG + out]]) {
    const z = WIDE + over
    plate(model, x0, -z, x1, z, TOP, TOP + 0.08, CREAM)
    model.level(outlineOf([x0, -z, x1, z].map((v) => v * 10)), TOP + 0.1, 'above', DECK)
    // The low wall around it.
    const edge = x0 < 0 ? x0 + 0.06 : x1 - 0.2
    plate(model, edge, -z + 0.06, edge + 0.14, z - 0.06, TOP + 0.08, TOP + 0.24, CREAM)
    for (const s of [-1, 1]) plate(model, x0 + 0.06, s > 0 ? z - 0.2 : -z + 0.06, x1 - 0.06, s > 0 ? z - 0.06 : -z + 0.2, TOP + 0.08, TOP + 0.24, CREAM)
  }
  for (const x of [2.75, 3.4]) {
    drum(model, x, tanks * 1.35, [0.25, TOP + 0.1], [0.25, TOP + 0.5], TANK, 12)
    drum(model, x, tanks * 1.35, [0.25, TOP + 0.5], [0.05, TOP + 0.58], TANK, 12)
  }
  // The middle part, with two sheets of metal that drain into a gutter each.
  model.slab(outlineOf([WEST, -WIDE + 0.01, EAST, WIDE - 0.01].map((v) => v * 10)), TOP, HIGH, CREAM)
  plate(model, WEST - 0.17, -WIDE - 0.34, EAST + 0.17, WIDE + 0.34, HIGH, HIGH + 0.11, CREAM)
  const [x0, x1, count] = [WEST + 0.1, EAST - 0.1, 22]
  for (const [north, south] of [[-2.05, -0.14], [0.06, 1.97]]) {
    const [low, high] = [HIGH + 0.15, HIGH + 0.27]
    for (let i = 0; i < count; i++) {
      const [a, b] = [THREE.MathUtils.lerp(x0, x1, i / count), THREE.MathUtils.lerp(x0, x1, (i + 1) / count)]
      model.flat([V(a, low, north), V(b, low, north), V(b, high, south), V(a, high, south)], V(0, 1, 0), SHEETS[i % 2])
    }
    model.flat([V(x0, HIGH, south), V(x1, HIGH, south), V(x1, high, south), V(x0, high, south)], V(0, 0, 1), GUTTER)
    model.level([[x0, south], [x1, south], [x1, south + 0.14], [x0, south + 0.14]], HIGH + 0.125, 'above', GUTTER)
    model.flat([V(x0, HIGH, north), V(x1, HIGH, north), V(x1, low, north), V(x0, low, north)], V(0, 0, -1), CREAM)
    for (const [x, way] of [[x0, -1], [x1, 1]]) model.flat([V(x, HIGH, north), V(x, HIGH, south), V(x, high, south), V(x, low, north)], V(way, 0, 0), CREAM)
  }
}

/** The open ground floor: pillars, parking between them, and the lobby up a few steps. */
function parking(model: Model, seed: number) {
  const whole = outlineOf([-LONG, -WIDE, LONG, WIDE].map((v) => v * 10))
  model.level(whole, GROUND - 0.09, 'below', PAINT.shade)
  model.level(whole, 0.03, 'above', PAVERS)
  for (const x of [-LONG + 0.16, WEST, -1.4, MIDDLE, 1, EAST, LONG - 0.16]) {
    for (const z of [-1.5, -0.45, 0.45, 1.5]) model.post(x, z, 0, GROUND - 0.09, Math.abs(x) > 3 ? 0.3 : 0.2, TAUPE)
  }
  model.slab(outlineOf([3, -11, 24, 10]), 0, GROUND - 0.09, TAUPE)
  const front = new Side(model, [0.3, 1], [2.4, 1], [0, 1], seed)
  front.panel(-front.half, front.half, 0.1, GROUND - 0.09, 0.01, PAINT.stucco)
  front.glass(-0.85, -0.2, 0.14, 0.62, 0.025, 2)
  front.glass(0, 0.85, 0.24, 0.62, 0.025, 4)
  for (let i = 0; i < 3; i++) front.block(-front.half, front.half, 0, 0.14 - i * 0.045, 0, 0.3 + i * 0.13, PAINT.plinth)
}

function create(plot: Plot, tanks: number, id: number): THREE.BufferGeometry {
  const site = new Site(plot)
  const model = new Model(id)
  model.face(plot.turn)
  for (let i = 0; i < site.corners.length; i++) {
    const side = site.side(model, i, 980 + i)
    const out = side.at(0, 0, 1).sub(side.at(0, 0, 0))
    if (Math.abs(out.z) > 0.5) longSide(side, 980 + i * 100)
    else gableEnd(side, 980 + i * 100)
  }
  roofs(model, tanks)
  parking(model, 1390)
  return site.finish(model, [], CREAM, id)
}

/** One model for each block, by footprint. */
export const V_RESIDENCE_MODELS = [{ plot: V_RESIDENCE_SOUTH, tanks: 1 }, { plot: V_RESIDENCE_NORTH, tanks: -1 }].map(({ plot, tanks }) => ({
  footprint: plot.footprint,
  create: (_tiles: THREE.Color, id: number) => create(plot, tanks, id),
  top: (_at: MapPoint) => HIGH + 0.3,
}))

/** The letter of each block, on a pillar at the end that faces the drive. */
export const V_RESIDENCE_SIGNS: Sign[] = [
  { plot: V_RESIDENCE_NORTH, letter: 'A' },
  { plot: V_RESIDENCE_SOUTH, letter: 'B' },
].map(({ plot, letter }) => {
  const site = new Site(plot)
  return {
    at: site.point(LONG + 0.02, 0.46, 1.5),
    wide: 0.28,
    high: 0.34,
    turn: site.facing(1, 0),
    ink: '#f3efe4',
    lines: [
      { text: 'BUILDING', size: 0.16, y: 0.16 },
      { text: letter, size: 0.6, y: 0.62 },
    ],
  }
})
