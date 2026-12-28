import * as THREE from 'three'
import { VIVORN, VIVORN_HALL, VIVORN_SHED } from '../data/campus'
import { VIVORN_HALL_OUTLINE, VIVORN_OUTLINE } from '../data/outlinesVivorn'
import type { MapPoint } from '../data/types'
import { panels } from './arena'
import { PAINT, Side, Site, boards, eavesAround, outlineOf, type Point, type Roof, type Sign } from './facade'
import { Model, V } from './model'

/*
 * The Vivorn (VV) Building: a long wing along the road that bends at an open hall of columns into a shorter wing, both
 * of red brick between white concrete bands, under one wide roof with solar panels. After pictures from the road and
 * from above on Google Maps, looked at for reference only. The backs, the round hall behind and the shed are a guess.
 *
 * x runs along the long wing and z out of its back. Positions are in reference pixels from `VIVORN.centre`, and heights
 * in world units.
 */

const PX = 0.1
/** Heights of the two upper floors, of the row of windows under the roof, and of the eaves. */
const FIRST = 1.0
const SECOND = 1.92
const TOP = 2.75
const EAVES = 3.35
const SLOPE = 0.34
const OVER = 0.75

const BRICK = new THREE.Color('#9c4a37')
const CREAM = new THREE.Color('#e4decb')
const DARK = new THREE.Color('#352c28')
const CONCRETE = new THREE.Color('#aaa69e')
const BLUE = new THREE.Color('#2f62b0')
const FASCIA = new THREE.Color('#b7a074')

/** Half the width of a wing, and half that of its roof in world units. */
const WIDE = 19
const SPAN = WIDE * PX + OVER
/** Where the middle of the long wing starts, where it bends, and how far the other wing runs from there. */
const START = -161
const BEND = -11
const RUN = 90
const DIAGONAL = Math.SQRT1_2

const ROOF: Roof = { edge: eavesAround(VIVORN_OUTLINE.map(([x, z]): Point => [x * PX, z * PX]), OVER), eaves: EAVES, slope: SLOPE }
const SITE = new Site(VIVORN)
export const vivornTop = (at: MapPoint) => SITE.top([ROOF], at)

export const VIVORN_SIGNS: Sign[] = [
  {
    at: SITE.point(-39 * PX, 1.21, -33 * PX - 0.02),
    wide: 2.2,
    high: 0.4,
    turn: SITE.facing(0, -1),
    ink: '#2b2a27',
    lines: [
      { text: 'วิวรณ์', size: 0.52, y: 0.32 },
      { text: 'VIVORN  VV', size: 0.32, y: 0.77 },
    ],
  },
]

/** One wall, between two points in reference pixels. */
const wall = (model: Model, [x0, z0]: Point, [x1, z1]: Point, out: Point, seed: number) =>
  new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], out, seed)

const slab = (model: Model, box: number[], y0: number, y1: number, color: THREE.Color) =>
  model.slab(outlineOf(box), y0, y1, color)

/** Brick piers from the first floor to the roof, white ledges and windows between them, and a cream ground floor. */
function bays(side: Side, u0: number, u1: number) {
  const count = Math.max(1, Math.round((u1 - u0) / 1.05))
  const width = (u1 - u0) / count
  side.panel(u0, u1, 0, FIRST, 0, CREAM)
  side.panel(u0, u1, FIRST, EAVES, 0, BRICK)
  side.block(u0, u1, TOP, TOP + 0.13, 0, 0.18, PAINT.white)
  for (let i = 0; i < count; i++) {
    const u = u0 + (i + 0.5) * width
    const half = Math.min(0.3, width * 0.3)
    side.glass(u - width * 0.36, u + width * 0.36, 0.26, 0.74, 0.015, 3)
    for (const y of [FIRST, SECOND]) {
      side.block(u - half - 0.04, u + half + 0.04, y + 0.28, y + 0.74, -0.02, 0.02, PAINT.white)
      side.glass(u - half, u + half, y + 0.31, y + 0.71, 0.025, 3)
    }
    side.block(u - width * 0.42, u + width * 0.42, FIRST - 0.13, FIRST + 0.2, 0, 0.28, PAINT.white)
    side.block(u - width * 0.42, u + width * 0.42, SECOND - 0.06, SECOND + 0.12, 0, 0.13, PAINT.white)
    side.glass(u - width * 0.4, u + width * 0.4, TOP + 0.18, EAVES - 0.14, 0.02, 4)
    if (i % 2 === 0) side.machine(u, FIRST + 0.2, 0.1)
  }
  for (let i = 0; i <= count; i++) {
    const u = u0 + i * width
    side.block(u - 0.09, u + 0.09, FIRST - 0.13, EAVES, 0, 0.22, BRICK)
    side.block(u - 0.045, u + 0.045, 0, FIRST - 0.13, 0, 0.05, PAINT.white)
  }
}

/** Brick squares in a white frame, with rows of louvres, and the top floor standing out over them. */
function squares(side: Side, u0: number, u1: number) {
  const count = Math.max(1, Math.round((u1 - u0) / 1.25))
  const width = (u1 - u0) / count
  side.panel(u0, u1, 0, EAVES, 0, BRICK)
  for (const y of [0, FIRST - 0.1, SECOND - 0.1]) side.block(u0, u1, y, y + 0.14, 0, 0.05, PAINT.white)
  for (let i = 0; i <= count; i++) {
    const u = u0 + i * width
    side.block(u - 0.06, u + 0.06, 0, TOP, 0, 0.06, PAINT.white)
  }
  for (let i = 0; i < count; i++) {
    const u = u0 + i * width
    for (const y of [FIRST + 0.44, SECOND + 0.34]) side.glass(u + 0.1, u + width - 0.1, y, y + 0.27, 0.015, 1, 3)
  }
  side.block(u0, u1, TOP - 0.14, TOP + 0.12, 0, 0.3, PAINT.white)
  side.block(u0, u1, TOP + 0.12, EAVES, 0, 0.24, BRICK)
  for (let i = 0; i < count; i++) {
    const u = u0 + i * width
    side.glass(u + 0.1, u + width - 0.1, TOP + 0.18, EAVES - 0.14, 0.255, 3)
  }
}

/** A part of a wall that is open: dark inside, with stairs between white landings. */
function open(side: Side, u0: number, u1: number, deep: number) {
  const { model } = side
  side.panel(u0, u1, 0, EAVES, -deep, DARK)
  side.end(u0, 0, EAVES, -deep, 0, 1, PAINT.white)
  side.end(u1, 0, EAVES, -deep, 0, -1, PAINT.white)
  for (const y of [FIRST, SECOND, TOP]) {
    side.block(u0, u1, y - 0.1, y, -deep, -0.04, PAINT.white)
    side.block(u0, u1, y, y + 0.24, -0.1, -0.04, PAINT.white)
  }
  for (const [y0, y1, way] of [[0, FIRST, 1], [FIRST, SECOND, -1], [SECOND, TOP, 1]]) {
    const [from, to] = way > 0 ? [u0 + 0.1, u1 - 0.1] : [u1 - 0.1, u0 + 0.1]
    model.beam(side.at(from, y0 + 0.04, -deep / 2), side.at(to, y1 - 0.06, -deep / 2), deep * 0.5, 0.08, CONCRETE, side.at(0, 0, 1).sub(side.at(0, 0, 0)))
  }
}

/** The front along the road and round the bend: squares and a stair at its far end, then bays, and the open hall. */
function front(model: Model) {
  const long = wall(model, [START, -WIDE], [-3, -WIDE], [0, -1], 931)
  /** Where a spot of the long wing is along this wall. */
  const u = (x: number) => long.near([x * PX, -WIDE * PX])
  squares(long, u(START), u(-135))
  open(long, u(-135), u(-122), 0.6)
  bays(long, u(-122), u(-22))

  const short = wall(model, [-3, -WIDE], [66, 50], [DIAGONAL, -DIAGONAL], 932)
  const bend = -short.half + 1.9
  bays(short, bend, short.half)

  // The hall at the bend: open to the roof, behind tall round columns.
  open(long, u(-22), u(-6), 0.75)
  open(short, -short.half + 0.28, bend, 0.75)
  for (const x of [-22, -13]) model.column(x * PX, -WIDE * PX - 0.06, 0, EAVES, 0.13, PAINT.white)
  model.column(-3 * PX, -WIDE * PX - 0.05, 0, EAVES, 0.13, PAINT.white)
  short.column(bend - 0.7, 0, EAVES, 0.06, 0.13, PAINT.white)
}

/** The other walls. */
function backs(model: Model) {
  const end = wall(model, [66, 50], [39, 77], [DIAGONAL, DIAGONAL], 933)
  squares(end, -end.half, end.half)
  for (const [from, to, out, seed] of [
    [[39, 77], [-19, WIDE], [-DIAGONAL, DIAGONAL], 934],
    [[-19, WIDE], [START, WIDE], [0, 1], 935],
    [[START, WIDE], [START, -WIDE], [-1, 0], 936],
  ] as [Point, Point, Point, number][]) {
    const side = wall(model, from, to, out, seed)
    bays(side, -side.half, side.half)
  }
}

/** The way in: a deep white porch with the name on it, on two round columns, over wide steps. */
function porch(model: Model) {
  slab(model, [-52, -33, -26, -WIDE], 0.99, 1.43, PAINT.white)
  for (const x of [-49, -29]) model.column(x * PX, -31 * PX, 0, 0.99, 0.13, PAINT.white)
  for (let k = 0; k < 3; k++) slab(model, [-50, -36 + k * 2, -28, -WIDE], 0, 0.06 * (k + 1), CONCRETE)
  const door = wall(model, [-32, -WIDE], [-46, -WIDE], [0, -1], 937)
  door.panel(-door.half, door.half, 0.74, 0.96, 0.08, BLUE)
}

/** Solar panels on both slopes of both wings. */
function solar(model: Model) {
  /** A spot on the roof, so far along a wing and out from its ridge. */
  const long = (x: number, z: number) => V(x, EAVES + (SPAN - Math.abs(z)) * SLOPE, z)
  const short = (run: number, out: number) =>
    V(BEND * PX + (run + out) * DIAGONAL, EAVES + (SPAN - Math.abs(out)) * SLOPE, (run - out) * DIAGONAL)
  const [start, bend, end] = [START * PX - OVER, BEND * PX, RUN * PX + OVER]
  /** How much farther the eaves of the outer side reach at the bend, and how much shorter those of the inner side. */
  const mitre = SPAN * Math.tan(Math.PI / 8)
  for (const s of [-1, 1]) {
    panels(model, [long(start + SPAN, 0), long(start, s * SPAN), long(bend - s * mitre, s * SPAN), long(bend, 0)])
    panels(model, [short(0, 0), short(-s * mitre, -s * SPAN), short(end, -s * SPAN), short(end - SPAN, 0)])
  }
}

/** The whole building. `id` is what the shader highlights it by. */
export function createVivorn(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(VIVORN.turn)
  front(model)
  backs(model)
  porch(model)
  solar(model)
  boards(model, ROOF, PAINT.timber, 0.07)
  return SITE.finish(model, [ROOF], tiles, id)
}

/** A low brick building with a window in each wall, under a roof of its own. */
function low(plot: typeof VIVORN_HALL, outline: Point[], eaves: number, fascia: THREE.Color, seed: number) {
  const site = new Site(plot)
  const corners = outline.map(([x, z]): Point => [x * PX, z * PX])
  const roof: Roof = { edge: eavesAround(corners, 0.35), eaves, slope: 0.45 }
  const create = (tiles: THREE.Color, id: number) => {
    const model = new Model(id)
    model.face(plot.turn)
    corners.forEach((from, i) => {
      const to = corners[(i + 1) % corners.length]
      const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
      const length = Math.hypot(dx, dz)
      const side = new Side(model, from, to, [dz / length, -dx / length], seed + i)
      side.panel(-side.half, side.half, 0, eaves, 0, BRICK)
      side.block(-side.half, side.half, 0, 0.14, 0, 0.04, PAINT.white)
      side.glass(-side.half * 0.6, side.half * 0.6, 0.4, eaves - 0.3, 0.015, 3)
    })
    boards(model, roof, fascia, 0.14)
    return site.finish(model, [roof], tiles, id)
  }
  return { footprint: plot.footprint, create, top: (at: MapPoint) => site.top([roof], at) }
}

export const VIVORN_MODELS = [
  { footprint: VIVORN.footprint, create: createVivorn, top: vivornTop },
  low(VIVORN_HALL, VIVORN_HALL_OUTLINE, 1.3, PAINT.timber, 940),
  low(VIVORN_SHED, [[-13, -28], [13, -28], [13, 28], [-13, 28]], 1.15, FASCIA, 950),
]
