import * as THREE from 'three'
import { STUDENTS } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, gable, outlineOf, shed, type Point, type Roof, type Sign } from './facade'
import { Model, UP, V } from './model'

/*
 * Student Development, the Pantagorn Building. What it is made of and how it looks is after pictures of its south and
 * east sides on Google Maps, which were looked at for reference only. Where its walls stand is from the street map, as
 * for every other building. The west and north sides are a guess.
 *
 * x runs to the east and z to the south, but for a slight turn. Positions are in reference pixels from
 * `STUDENTS.centre`, and heights in world units.
 */

const PX = 0.1
/** Height of the terrace and of the floors that go on from it. */
const FLOOR = 0.2
const EAVES = 1.36
const TILE = new THREE.Color('#a9503d')
const ORANGE = new THREE.Color('#d27a4c')
const BLUE = new THREE.Color('#2f6fb4')
const LEAF = [new THREE.Color('#5f7f38'), new THREE.Color('#74934a')]

/** The brown roofs: the west wing, the row behind the courtyard and the open hall in the east. */
const BROWN_ROOF: Roof = { edge: eavesAround(outlineOf([-52, -8, 54, 50, 17, 14, -14, 66]), 0.45), eaves: EAVES, slope: 0.36 }
const ORANGE_ROOF: Roof = { edge: eavesAround(outlineOf([-53, -42, 44, -17]), 0.4), eaves: 1.5, slope: 0.4, tiles: ORANGE }
const ROOFS = [BROWN_ROOF, ORANGE_ROOF]

const SITE = new Site(STUDENTS)
export const studentsTop = (at: MapPoint) => SITE.top(ROOFS, at)

/** The white frame with the name on it, at the south end of the west wing. */
const FRAME = { west: -44, east: -28, front: 76, sign: 1.2, top: 1.6 }

export const STUDENTS_SIGNS: Sign[] = [
  {
    at: SITE.point(((FRAME.west + FRAME.east) / 2) * PX, (FRAME.sign + FRAME.top) / 2, FRAME.front * PX + 0.015),
    wide: 1.2,
    high: 0.36,
    turn: SITE.facing(0, 1),
    ink: '#33363a',
    lines: [
      { text: 'พันธกร', size: 0.56, y: 0.34 },
      { text: 'PANTAGORN', size: 0.28, y: 0.82 },
    ],
  },
  {
    at: SITE.point(4.8, 0.46, 9.04),
    wide: 1.3,
    high: 0.64,
    turn: SITE.facing(0, 1),
    glow: 0.55,
    ink: '#2f7fe0',
    lines: [{ text: 'PYU', size: 0.95, y: 0.52 }],
  },
  {
    at: SITE.point(6.25, 0.42, 9.04),
    wide: 1.6,
    high: 0.36,
    turn: SITE.facing(0, 1),
    glow: 0.55,
    ink: '#8fdcff',
    lines: [{ text: 'Student Affairs', size: 0.54, y: 0.5 }],
  },
]

type Way = 'north' | 'east' | 'south' | 'west'
const OUT: Record<Way, Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/** One wall, between two points in reference pixels. */
const wall = (model: Model, [x0, z0]: Point, [x1, z1]: Point, way: Way, seed: number) =>
  new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], OUT[way], seed)

/** A window in a white frame. */
function framed(side: Side, u: number, half: number, y0: number, y1: number, d: number, across = 3) {
  side.block(u - half - 0.05, u + half + 0.05, y0 - 0.05, y1 + 0.05, d - 0.02, d + 0.03, PAINT.white)
  side.glass(u - half, u + half, y0, y1, d + 0.035, across)
}

/** Brick under the eaves, with round white columns before it and a window in every other bay. */
function brick(side: Side, first = 0) {
  const { half } = side
  const count = Math.max(1, Math.round((half * 2) / 1.05))
  const width = (half * 2) / count
  side.panel(-half, half, 0, EAVES, 0, PAINT.brick)
  side.block(-half, half, 0, 0.1, 0, 0.04, PAINT.plinth)
  side.block(-half, half, EAVES - 0.24, EAVES - 0.1, 0, 0.05, PAINT.white)
  for (let i = 0; i < count; i++) if ((i + first) % 2 === 0) framed(side, -half + (i + 0.5) * width, Math.min(0.34, width * 0.34), 0.46, 0.96, 0)
  for (let i = 0; i <= count; i++) side.column(-half + i * width, 0, EAVES - 0.1, 0.24, 0.07, PAINT.white)
}

/** The brick wing in the west, with the name at its south end, and the closed row behind the courtyard. */
function brickWing(model: Model) {
  brick(wall(model, [-49, 63], [-49, -5], 'west', 201))
  brick(wall(model, [-49, -5], [20, -5], 'north', 202))
  brick(wall(model, [-17, 11], [-17, 63], 'east', 203), 1)
  const south = wall(model, [-17, 63], [-49, 63], 'south', 204)
  south.panel(-south.half, south.half, 0, EAVES, 0, PAINT.brick)
  framed(south, -south.half + 0.55, 0.36, 0.46, 1, 0)
  for (const x of [-16, -27]) south.column(south.near([x * PX, 6.3]), 0, EAVES - 0.1, 0.24, 0.07, PAINT.white)

  // The row behind the courtyard: glass doors between white posts.
  const row = wall(model, [20, 11], [-17, 11], 'south', 205)
  row.panel(-row.half, row.half, 0, EAVES, 0, PAINT.white)
  for (let i = 0; i < 4; i++) {
    const u = -row.half + (i + 0.5) * ((row.half * 2) / 4)
    row.glass(u - 0.36, u + 0.36, FLOOR + 0.02, 1.06, 0.012, 4)
  }

  // The white frame: two posts and a deep beam, with curtained glass over brick between them.
  const { west, east, front, sign, top } = FRAME
  const face = wall(model, [east, front], [west, front], 'south', 206)
  const { half } = face
  face.block(-half, half, sign, top, -1.4, 0, PAINT.white)
  for (const s of [-1, 1]) {
    const [u0, u1] = [s * half, s * (half - 0.13)].sort((a, b) => a - b)
    face.block(u0, u1, 0, sign, -0.2, 0, PAINT.white)
  }
  face.panel(-half, half, 0, sign, -0.12, PAINT.brick)
  face.block(-half + 0.13, half - 0.13, 0.5, 0.56, -0.12, -0.04, PAINT.white)
  face.glass(-half + 0.16, half - 0.16, 0.56, sign - 0.02, -0.1, 4, 2)
  for (const [x, way] of [[west, 'west'], [east, 'east']] as [number, Way][]) {
    const flank = wall(model, [x, 63], [x, front], way, 207)
    flank.panel(-flank.half, flank.half, 0, sign, -0.002, PAINT.brick)
  }
}

/** The open hall in the east: round columns all around, with white parapets between them on the side of the road. */
function hall(model: Model) {
  const [west, east, north, south] = [19, 52, -6, 48]
  const high = EAVES - 0.1
  const road = wall(model, [east, north], [east, south], 'east', 211)
  const yard = wall(model, [west, south], [west, 14], 'west', 212)
  const front = wall(model, [east, south], [west, south], 'south', 213)
  for (const [side, bays] of [[road, 7], [yard, 4], [front, 3]] as [Side, number][]) {
    const width = (side.half * 2) / bays
    side.block(-side.half, side.half, high - 0.16, high, -0.12, 0.04, PAINT.white)
    side.panel(-side.half, side.half, high - 0.16, high, -0.12, PAINT.white)
    for (let i = 0; i <= bays; i++) {
      const u = -side.half + i * width
      side.column(u, 0, high, -0.04, 0.085, PAINT.white)
      if (side === road && i < bays) side.block(u, u + width, 0.36, 0.6, -0.08, 0, PAINT.white)
    }
  }
  // The rooms inside, all dark glass.
  for (const [from, to, way] of [
    [[45, -4], [45, 26], 'east'],
    [[45, 26], [19, 26], 'south'],
    [[52, -5], [19, -5], 'north'],
  ] as [Point, Point, Way][]) {
    const side = wall(model, from, to, way, 214)
    side.panel(-side.half, side.half, 0, EAVES, 0, way === 'north' ? PAINT.white : PAINT.coping)
    if (way !== 'north') side.glass(-side.half, side.half, FLOOR, high - 0.16, 0.012, Math.round(side.half * 4), 2)
  }
  // Two wooden tables with benches.
  for (const [x, z] of [[28, 38], [40, 34]]) {
    model.post(x * PX, z * PX, FLOOR, FLOOR + 0.2, 0.1, PAINT.door)
    model.beam(V(x * PX - 0.26, FLOOR + 0.22, z * PX), V(x * PX + 0.26, FLOOR + 0.22, z * PX), 0.24, 0.04, PAINT.step)
    for (const s of [-1, 1]) model.beam(V(x * PX - 0.26, FLOOR + 0.12, z * PX + s * 0.22), V(x * PX + 0.26, FLOOR + 0.12, z * PX + s * 0.22), 0.09, 0.04, PAINT.step)
  }
}

/** The pavilion with the orange roof: open at the road, on square posts, with a lean-to on its north side. */
function pavilion(model: Model, brown: THREE.Color) {
  const [west, east, north, south, open] = [-50, 41, -39, -20, 14]
  const high = ORANGE_ROOF.eaves - 0.1
  const box = (x0: number, z0: number, x1: number, z1: number) => outlineOf([x0, z0, x1, z1])
  model.slab(box(open, -55, 44, -17), -0.05, 0.1, PAINT.coping)

  // The closed part. Only its outside shows.
  for (const [from, to, way] of [
    [[west, south], [west, north], 'west'],
    [[west, north], [open, north], 'north'],
    [[open, south], [west, south], 'south'],
  ] as [Point, Point, Way][]) {
    const side = wall(model, from, to, way, 221)
    const bays = Math.max(1, Math.round((side.half * 2) / 1.3))
    side.panel(-side.half, side.half, 0, high, 0, PAINT.white)
    side.block(-side.half, side.half, 0, 0.12, 0, 0.04, PAINT.plinth)
    for (let i = 0; i < bays; i++) framed(side, -side.half + ((i + 0.5) * side.half * 2) / bays, 0.34, 0.5, 1.02, 0)
  }
  const back = wall(model, [open, north], [open, south], 'east', 222)
  back.panel(-back.half, back.half, 0, high, 0, PAINT.coping)
  back.glass(-back.half, back.half, 0.1, 1.1, 0.012, 6, 2)
  // A blue poster stands in the hall.
  const poster = wall(model, [20, -32], [20, -24], 'east', 223)
  poster.panel(-poster.half, poster.half, 0.16, 0.86, 0, BLUE)

  for (const x of [east, (east + open) / 2, open + 3]) {
    for (const z of [north, south]) model.post(x * PX, z * PX, 0, high, 0.16, PAINT.white)
  }
  for (const [from, to] of [[[east, north], [east, south]], [[open, north], [east, north]], [[open, south], [east, south]]] as [Point, Point][]) {
    model.beam(V(from[0] * PX, high - 0.13, from[1] * PX), V(to[0] * PX, high - 0.13, to[1] * PX), 0.13, 0.26, PAINT.white)
  }
  const front = wall(model, [44, -42], [44, -17], 'east', 224)
  gable(front, 0, ORANGE_ROOF, ORANGE, { half: 0.55, d: -0.32, up: 0.02, overhang: 0.4, pitch: 0.54, color: PAINT.white })

  // The lean-to.
  shed(model, [[0, -4.1], [4.6, -4.1]], [[0, -5.8], [4.6, -5.8]], [1.4, 1.08], ORANGE)
  for (const x of [2, 15, 28, 42]) model.post(x * PX, -5.5, 0, 0.98, 0.15, PAINT.white)

  // A round stone table with two benches, between the two roofs.
  model.column(4.95, -1.3, 0, 0.2, 0.06, PAINT.plinth)
  model.column(4.95, -1.3, 0.2, 0.24, 0.16, PAINT.shade)
  model.level(Array.from({ length: 12 }, (_, i): Point => [4.95 + Math.cos((i / 6) * Math.PI) * 0.16, -1.3 + Math.sin((i / 6) * Math.PI) * 0.16]), 0.24, 'above', PAINT.shade)
  for (const s of [-1, 1]) model.beam(V(4.8, 0.1, -1.3 + s * 0.26), V(5.1, 0.1, -1.3 + s * 0.26), 0.09, 0.05, PAINT.shade)
  // The brown roof comes up to the orange one, with a gutter between them.
  model.beam(V(-5.2, 1.3, -1.28), V(4.4, 1.3, -1.28), 0.08, 0.08, brown.clone().multiplyScalar(0.7))
}

/** The red terrace with its white edge, the steps down to the south and the ramp beside them. */
function terrace(model: Model) {
  const floor = outlineOf([-14, 11, 19, -6, 56, 80])
  const inner = outlineOf([-13, 11, 19, -6, 55, 79])
  model.slab(floor, -0.05, FLOOR, PAINT.white)
  model.level(inner, FLOOR + 0.006, 'above', TILE)

  const front = wall(model, [38, 80], [13, 80], 'south', 231)
  for (let k = 0; k < 4; k++) front.block(-front.half, front.half, -0.05, FLOOR - k * 0.05 + 0.007, -0.1, k * 0.13 + 0.06, TILE)
  for (const s of [-1, 1]) {
    const [u0, u1] = [s * front.half, s * (front.half + 0.08)].sort((a, b) => a - b)
    front.block(u0, u1, -0.05, FLOOR + 0.05, -0.1, 0.56, PAINT.white)
  }
  // Brown paving from the steps and the ramp to the road.
  model.slab([[1.1, 8], [4, 8], [4, 12.4], [0, 14], [0, 10.3], [1.1, 10.3]], -0.05, 0.035, PAINT.step)

  // The ramp, between two white walls, with a dark handrail.
  const [west, east, top, foot] = [1, 9, 79, 103]
  const slope = [V(west * PX, FLOOR, top * PX), V(east * PX, FLOOR, top * PX), V(east * PX, 0.03, foot * PX), V(west * PX, 0.03, foot * PX)]
  model.flat(slope, UP, PAINT.paving)
  for (const x of [west, east]) {
    const [near, far] = [V(x * PX, 0.17, foot * PX), V(x * PX, 0.34, top * PX)]
    model.beam(near, far, 0.08, 0.34, PAINT.white)
    const lift = V(0, 0.3, 0)
    if (x === west) model.beam(near.clone().add(lift), far.clone().add(lift), 0.03, 0.03, PAINT.frame)
    if (x === west) for (const t of [0.05, 0.35, 0.65, 0.95]) model.beam(near.clone().lerp(far, t), near.clone().lerp(far, t).add(lift), 0.025, 0.025, PAINT.frame, V(1, 0, 0))
  }

  // The low white wall around the lawn with the letters, and the bars those stand on.
  const kerb: Point[] = [[4.05, 8.1], [4.05, 9.3], [7.2, 9.3]]
  kerb.slice(1).forEach(([x, z], i) => model.beam(V(kerb[i][0], 0.06, kerb[i][1]), V(x, 0.06, z), 0.1, 0.14, PAINT.white))
  model.beam(V(4.25, 0.12, 9), V(5.25, 0.12, 9), 0.05, 0.06, BLUE)
  model.beam(V(5.5, 0.25, 9), V(7, 0.25, 9), 0.03, 0.03, PAINT.white)
  for (const x of [5.55, 6.25, 6.95]) model.post(x, 9, 0, 0.25, 0.03, PAINT.white)
}

/** The fan palm to the right of the steps. */
function palm(model: Model, x: number, z: number) {
  const high = 1.25
  model.column(x, z, 0, high, 0.055, PAINT.plinth)
  const heart = V(x, high, z)
  const [leaves, out] = [15, 0.62]
  for (let i = 0; i < leaves; i++) {
    const turn = i * 2.4
    // The youngest leaves stand up, and the oldest hang down.
    const lift = THREE.MathUtils.lerp(1.15, -0.75, i / (leaves - 1))
    const way = V(Math.cos(turn) * Math.cos(lift), Math.sin(lift), Math.sin(turn) * Math.cos(lift))
    const across = V(-Math.sin(turn), 0, Math.cos(turn))
    const root = heart.clone().addScaledVector(way, 0.12)
    const tip = heart.clone().addScaledVector(way, out).add(V(0, -0.1, 0))
    for (const s of [-1, 1]) {
      const edge = heart.clone().addScaledVector(way, out * 0.68).addScaledVector(across, s * 0.24).add(V(0, -0.05, 0))
      for (const side of [1, -1]) model.flat([root, edge, tip], V(0, side, 0).addScaledVector(way, side * 0.01), LEAF[i % 2])
    }
  }
}

/** The whole building. `id` is what the shader highlights it by. */
export function createStudents(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(STUDENTS.turn)
  terrace(model)
  brickWing(model)
  hall(model)
  pavilion(model, tiles)
  palm(model, 4.5, 8.55)
  boards(model, BROWN_ROOF, PAINT.white, 0.12)
  boards(model, ORANGE_ROOF, PAINT.white, 0.12)
  return SITE.finish(model, ROOFS, tiles, id)
}
