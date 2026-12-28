import * as THREE from 'three'
import { LAW } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, gable, type Point, type Roof, type Sign } from './facade'
import { Model, V } from './model'

/*
 * The Faculty of Law, the Puvinichchai Building. Its front is after a photograph by Ryomaandres on Wikimedia Commons,
 * "Payap University 47.jpg", CC BY-SA 4.0. The photograph shows nothing of the other sides, so those are a guess: the
 * same floors and windows, without the arches.
 *
 * It is built in line with its walls. x runs along the front, to the north-east, and z from the front to the back. All
 * in world units, measured from `LAW.centre`.
 */

const BASE = 0.32
/** Top of the arches' wall, two storeys up, and of the ledge on it. */
const ARCADE = 2.2
const LEDGE = 2.36
/** Floor of the top storey, and the band of windows in it. */
const TOP = 3.3
const BAND: [number, number] = [3.5, 4.14]
const EAVES = 4.4
/** How much the roof climbs over a distance of one. */
const SLOPE = 0.4

/** Middle of the front. */
const MIDDLE = 0.3
const FRONT = -9
/** Half the width of the front. */
const HALF = 8.1
/** Front of the porch, and half its width. */
const PORCH = -10.1
const PORCH_HALF = 2.1
/** Width of one arch with its pillar, and where the first and last begin, from the middle of the front. */
const BAY = 1.3
const ARCHES: [number, number] = [2.95, 6.85]
/** How far the arches stand before the wall, and how far the wall behind them is set back. */
const PROUD = 0.12
const DEEP = -0.32

/** One side of the building, with the parts it is made of. */
class LawSide extends Side {
  /** A wall with a round arch in it, from the plinth up to the ledge. `half` is half the opening. */
  arch(middle: number, width: number, half: number, d0: number, d1: number) {
    const spring = ARCADE - 0.2 - half
    for (const s of [-1, 1]) {
      const [u0, u1] = [middle + (s * width) / 2, middle + s * half].sort((a, b) => a - b)
      this.block(u0, u1, BASE, ARCADE, d0, d1, PAINT.white)
      // The moulding the arch starts from.
      this.block(u0, u1 + (s < 0 ? 0.03 : 0), spring - 0.07, spring, d0, d1 + 0.035, PAINT.white)
    }
    const steps = 12
    const on = (i: number): [number, number] => {
      const a = Math.PI * (1 - i / steps)
      return [middle + Math.cos(a) * half, spring + Math.sin(a) * half]
    }
    for (let i = 0; i < steps; i++) {
      const [[u0, y0], [u1, y1]] = [on(i), on(i + 1)]
      this.model.flat([this.at(u0, y0, d1), this.at(u1, y1, d1), this.at(u1, ARCADE, d1), this.at(u0, ARCADE, d1)], this.out, PAINT.white)
      const inward = this.along.clone().multiplyScalar(middle - (u0 + u1) / 2).setY(spring - (y0 + y1) / 2)
      this.model.flat([this.at(u0, y0, d0), this.at(u1, y1, d0), this.at(u1, y1, d1), this.at(u0, y0, d1)], inward, PAINT.shade)
    }
  }

  /** A flat pillar on the wall, with a foot and a head. */
  pilaster(u: number, y1: number, d: number, wide = 0.2) {
    this.block(u - wide / 2, u + wide / 2, BASE, y1, d, d + 0.05, PAINT.white)
    this.block(u - wide / 2 - 0.03, u + wide / 2 + 0.03, BASE, BASE + 0.13, d, d + 0.08, PAINT.white)
    this.block(u - wide / 2 - 0.03, u + wide / 2 + 0.03, y1 - 0.08, y1, d, d + 0.08, PAINT.white)
  }

  /** The two lower storeys between two pillars: windows, and bands of brick below and above. */
  lower(u: number, half: number, d: number) {
    for (const [y0, y1] of [[BASE, 0.46], [1.0, 1.2], [1.36, 1.55]]) this.panel(u - half, u + half, y0, y1, d + 0.012, PAINT.brick)
    this.glass(u - half, u + half, 0.5, 0.97, d + 0.012, half > 0.35 ? 4 : 3, 2)
    this.glass(u - half, u + half, 1.58, 2.04, d + 0.012, half > 0.35 ? 4 : 3, 2)
  }

  /** The third storey: a window, and the box above it that holds the machines of the air conditioning. */
  third(u: number, half: number, d: number, boxed: boolean) {
    this.block(u - half - 0.05, u + half + 0.05, 2.45, 2.5, d, d + 0.05, PAINT.shade)
    this.glass(u - half, u + half, 2.5, 3.0, d + 0.012, half > 0.3 ? 4 : 2, 2)
    if (!boxed) return
    this.block(u - half - 0.12, u + half + 0.12, 3.1, TOP, d, d + 0.2, PAINT.white)
    for (const s of [-0.24, 0.2]) this.machine(u + s, TOP, d + 0.05)
  }

  /** The top storey from one double post to the next: a band of windows on a band of brick. */
  top(u0: number, u1: number, d: number) {
    this.panel(u0, u1, TOP, BAND[0], d + 0.012, PAINT.brick)
    this.glass(u0, u1, ...BAND, d + 0.012, Math.max(2, Math.round((u1 - u0) / 0.32)), 2)
    this.panel(u0, u1, BAND[1], EAVES, d + 0.012, PAINT.shade)
    for (const u of [u0, u1]) {
      for (const s of [-0.065, 0.065]) this.block(u + s - 0.035, u + s + 0.035, TOP - 0.04, EAVES, d, d + 0.07, PAINT.white)
    }
  }

  /** The ledge that goes around the building above the second storey. */
  ledge(u0: number, u1: number, d: number) {
    this.block(u0, u1, ARCADE, LEDGE, d - 0.02, d + 0.13, PAINT.white)
    this.block(u0, u1, ARCADE - 0.07, ARCADE, d - 0.02, d + 0.07, PAINT.white)
  }
}

function front(model: Model) {
  const side = new LawSide(model, [MIDDLE - HALF, FRONT], [MIDDLE + HALF, FRONT], [0, -1], 11)
  // Set back behind the arches and the porch, flush at both ends.
  side.panel(-ARCHES[1], ARCHES[1], 0, ARCADE, DEEP, PAINT.white)
  side.panel(-HALF, HALF, ARCADE, EAVES, 0, PAINT.white)
  side.model.flat([side.at(-ARCHES[1], ARCADE, DEEP), side.at(ARCHES[1], ARCADE, DEEP), side.at(ARCHES[1], ARCADE, PROUD), side.at(-ARCHES[1], ARCADE, PROUD)], V(0, -1, 0), PAINT.shade)

  for (const s of [-1, 1]) {
    const range = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b])
    // The solid bay at the end.
    const end = s * ((ARCHES[1] + HALF) / 2)
    side.block(...range(ARCHES[1], HALF), 0, ARCADE, DEEP, 0, PAINT.white)
    side.block(...range(ARCHES[1], HALF), 0, BASE, 0, 0.08, PAINT.plinth)
    side.lower(end, 0.38, 0)
    side.third(end, 0.36, 0, false)
    side.pilaster(s * (HALF - 0.11), ARCADE - 0.07, 0)
    side.ledge(...range(ARCHES[1], HALF + 0.12), 0)
    side.top(...range(ARCHES[1], HALF - 0.12), 0)

    for (let u = ARCHES[0] + BAY / 2; u < ARCHES[1]; u += BAY) {
      side.arch(s * u, BAY, 0.44, DEEP, PROUD)
      side.lower(s * u, 0.42, DEEP)
      side.third(s * u, 0.4, 0, true)
      side.top(...range(u - BAY / 2, u + BAY / 2), 0)
    }
    for (let u = ARCHES[0]; u < ARCHES[1] + 0.1; u += BAY) side.pilaster(s * u, ARCADE - 0.07, PROUD)
    side.block(...range(ARCHES[0] - 0.14, ARCHES[1] + 0.14), 0, BASE, DEEP, PROUD + 0.09, PAINT.plinth)
    side.ledge(...range(PORCH_HALF, ARCHES[1] + 0.14), PROUD)

    // The open bay between the arches and the porch.
    const link = s * ((PORCH_HALF + ARCHES[0]) / 2)
    side.lower(link, 0.31, DEEP)
    side.block(...range(PORCH_HALF, ARCHES[0]), ARCADE - 0.14, ARCADE, DEEP, PROUD, PAINT.white)
    side.third(link + s * 0.12, 0.16, 0, false)
    side.top(...range(1.85, ARCHES[0]), 0)
    for (const u of [2.2, 2.5]) side.machine(s * u, TOP, 0.03)
  }
}

/** The porch in the middle of the front, with the black sign on it and the gable behind that. */
function porch(model: Model, tiles: THREE.Color) {
  const wall = new LawSide(model, [MIDDLE - HALF, FRONT], [MIDDLE + HALF, FRONT], [0, -1], 12)
  const side = new LawSide(model, [MIDDLE - PORCH_HALF, PORCH], [MIDDLE + PORCH_HALF, PORCH], [0, -1], 13)
  const thick = -0.3

  // Doors below, and the same bands and windows as elsewhere beside and above them.
  wall.panel(-0.62, 0.62, BASE, 1.36, DEEP + 0.02, PAINT.door)
  wall.glass(-0.54, 0.54, BASE + 0.04, 1.12, DEEP + 0.035, 4)
  wall.glass(-0.54, 0.54, 1.58, 2.04, DEEP + 0.012, 5, 2)
  for (const u of [-1.35, 1.35]) wall.lower(u, 0.4, DEEP)

  for (const u of [-BAY, 0, BAY]) side.arch(u, BAY, 0.46, thick, 0)
  for (const s of [-1, 1]) {
    const [u0, u1] = [s * 1.95, s * PORCH_HALF].sort((a, b) => a - b)
    side.block(u0, u1, BASE, ARCADE, thick, 0, PAINT.white)
    for (const u of [0.65, 1.97]) side.pilaster(s * u, ARCADE - 0.07, 0, u > 1 ? 0.24 : 0.2)
    // Open to the sides, below a beam.
    const flank = new LawSide(model, [MIDDLE + s * PORCH_HALF, FRONT], [MIDDLE + s * PORCH_HALF, PORCH], [s, 0], 14)
    flank.block(-flank.half, flank.half, ARCADE - 0.2, ARCADE, -0.3, 0, PAINT.white)
    flank.ledge(-flank.half, flank.half + 0.13, 0)
    flank.block(-flank.half, flank.half + 0.05, LEDGE, 3.08, -0.08, 0.05, PAINT.sign)
    flank.block(-flank.half, flank.half + 0.06, 3.08, 3.12, -0.1, 0.07, PAINT.coping)
    // A lamp under the ceiling.
    const lamp = side.at(s * 0.65, 0, -0.75)
    model.beam(lamp.clone().setY(ARCADE), lamp.clone().setY(1.86), 0.025, 0.025, PAINT.frame, V(1, 0, 0))
    model.beam(lamp.clone().setY(1.86), lamp.clone().setY(1.74), 0.15, 0.15, PAINT.lamp, V(1, 0, 0))
  }
  side.ledge(-PORCH_HALF - 0.13, PORCH_HALF + 0.13, 0)
  side.block(-PORCH_HALF - 0.05, PORCH_HALF + 0.05, LEDGE, 3.08, -0.08, 0.05, PAINT.sign)
  side.block(-PORCH_HALF - 0.07, PORCH_HALF + 0.07, 3.08, 3.12, -0.1, 0.07, PAINT.coping)
  const deck: Point[] = [[MIDDLE - PORCH_HALF, FRONT], [MIDDLE + PORCH_HALF, FRONT], [MIDDLE + PORCH_HALF, PORCH], [MIDDLE - PORCH_HALF, PORCH]]
  model.level(deck, LEDGE - 0.02, 'above', PAINT.boards)
  model.level(deck, ARCADE, 'below', PAINT.shade)

  // The bay above, which stands out a little, under a jut of the roof.
  const bay = 1.85
  const upper = FRONT - 0.4
  const middle = new LawSide(model, [MIDDLE - bay, upper], [MIDDLE + bay, upper], [0, -1], 15)
  middle.panel(-bay, bay, LEDGE - 0.02, EAVES, 0, PAINT.white)
  for (const s of [-1, 1]) {
    const [u0, u1] = [s * GABLE.half, s * (bay - 0.1)].sort((a, b) => a - b)
    middle.top(u0, u1, 0)
    const flank = new LawSide(model, [MIDDLE + s * bay, FRONT], [MIDDLE + s * bay, upper], [s, 0], 16)
    flank.panel(-flank.half, flank.half, LEDGE - 0.02, EAVES, 0, PAINT.white)
    flank.panel(-flank.half, flank.half, TOP, BAND[0], 0.012, PAINT.brick)
    flank.glass(-flank.half + 0.04, flank.half - 0.06, ...BAND, 0.012, 1, 2)
  }

  // The gable, a tall slab of rough plaster in a white edge.
  const { half, shoulder, peak, face } = GABLE
  const slab = new LawSide(model, [MIDDLE - half, face], [MIDDLE + half, face], [0, -1], 17)
  const back = -0.62
  const shape: [number, number][] = [[-half, LEDGE], [-half, shoulder], [0, peak], [half, shoulder], [half, LEDGE]]
  slab.model.flat(shape.map(([u, y]) => slab.at(u, y, 0)), V(0, 0, -1), PAINT.stucco)
  slab.model.flat(shape.map(([u, y]) => slab.at(u, y, back)), V(0, 0, 1), PAINT.white)
  shape.slice(1).forEach(([u, y], i) => {
    const [u0, y0] = shape[i]
    const out = V(y - y0, u0 - u, 0)
    // Outwards is away from the middle of the slab.
    if (out.x * (u0 + u) + out.y < 0) out.negate()
    slab.model.flat([slab.at(u0, y0, 0), slab.at(u, y, 0), slab.at(u, y, back), slab.at(u0, y0, back)], out, PAINT.white)
    model.beam(slab.at(u0, y0, 0.01), slab.at(u, y, 0.01), 0.07, 0.07, PAINT.white, V(0, 0, 1))
  })

  // A landing before the doors and the open bays, with steps around it.
  const wide = ARCHES[0] - 0.14
  const landing = (more: number): Point[] => {
    const [x0, x1, z] = [MIDDLE - wide - more, MIDDLE + wide + more, PORCH - 0.18 - more]
    return [[x0, FRONT - DEEP], [x0, z], [x1, z], [x1, FRONT - DEEP]]
  }
  const steps = 4
  for (let k = 0; k < steps; k++) model.slab(landing(k * 0.16), -0.05, BASE - (k * BASE) / steps, k === 0 ? PAINT.paving : k % 2 ? PAINT.step : PAINT.paving)
  for (const s of [-1.05, 1.05]) {
    const [high, low] = [side.at(s, BASE + 0.34, 0.12), side.at(s, 0.4, 0.74)]
    model.beam(high, low, 0.035, 0.035, PAINT.coping)
    for (const p of [high, low]) model.beam(p.clone().setY(0), p, 0.03, 0.03, PAINT.coping, V(1, 0, 0))
  }

  for (const s of [-1, 1]) for (const u of [2.45, 4.2, 5.95]) gable(wall, s * u, ROOF, tiles, { half: 0.34, d: -0.75, up: 0.32, overhang: OVERHANG })
}

/** The slab behind the sign: half its width, the heights of its corners and tip, and where its face stands. */
const GABLE = { half: 0.74, shoulder: 4.98, peak: 5.34, face: PORCH + 0.12 }

/** A side the photograph does not show. */
function plain(model: Model, from: Point, to: Point, out: Point, seed: number) {
  const side = new LawSide(model, from, to, out, seed)
  const { half } = side
  const margin = 0.12
  const bays = Math.max(1, Math.round((half * 2 - margin * 2) / BAY))
  const width = (half * 2 - margin * 2) / bays
  side.panel(-half, half, 0, EAVES, 0, PAINT.white)
  side.block(-half, half, 0, BASE, -0.05, 0.08, PAINT.plinth)
  side.ledge(-half, half, 0)
  for (let i = 0; i <= bays; i++) side.pilaster(-half + margin + i * width, ARCADE - 0.07, 0)
  for (let i = 0; i < bays; i++) {
    const u = -half + margin + (i + 0.5) * width
    side.lower(u, 0.4, 0)
    side.third(u, 0.4, 0, false)
    side.top(u - width / 2, u + width / 2, 0)
  }
}

/** How far the eaves stand out from the walls. */
const OVERHANG = 0.5

/** The walls but for the porch, from the corner at the left of the front as seen from inside, and the eaves over them. */
const CORNERS: Point[] = [[-7.8, -9], [8.4, -9], [8.4, 1.8], [2.6, 1.8], [2.6, 8.7], [-4, 8.7], [-4, 2], [-7.8, 2]]
const JUT = { half: 2.25, z: FRONT - 0.84 }
const EDGE: Point[] = [
  [-7.8 - OVERHANG, -9 - OVERHANG], [MIDDLE - JUT.half, -9 - OVERHANG], [MIDDLE - JUT.half, JUT.z], [MIDDLE + JUT.half, JUT.z], [MIDDLE + JUT.half, -9 - OVERHANG],
  [8.4 + OVERHANG, -9 - OVERHANG], [8.4 + OVERHANG, 1.8 + OVERHANG], [2.6 + OVERHANG, 1.8 + OVERHANG], [2.6 + OVERHANG, 8.7 + OVERHANG],
  [-4 - OVERHANG, 8.7 + OVERHANG], [-4 - OVERHANG, 2 + OVERHANG], [-7.8 - OVERHANG, 2 + OVERHANG],
]

const ROOF: Roof = { edge: EDGE, eaves: EAVES, slope: SLOPE }
const SITE = new Site(LAW)

/** Height of the roof over a point on the map. */
export const lawTop = (at: MapPoint) => SITE.top([ROOF], at)

/** The name over the porch, and the university's on the gable. */
export const LAW_SIGNS: Sign[] = [
  {
    at: SITE.point(MIDDLE, (LEDGE + 3.08) / 2, PORCH - 0.062),
    wide: 2.4,
    high: 0.66,
    turn: SITE.facing(0, -1),
    ink: '#f1eee4',
    lines: [
      { text: 'ผู้วินิจฉัย', size: 0.42, y: 0.3 },
      { text: 'PUVINICHCHAI', size: 0.23, y: 0.67 },
      { text: '(JUDGES)', size: 0.17, y: 0.89 },
    ],
  },
  {
    at: SITE.point(MIDDLE, 4.3, GABLE.face - 0.012),
    wide: 0.9,
    high: 0.36,
    turn: SITE.facing(0, -1),
    ink: '#3b3f44',
    lines: [
      { text: 'PAYAP', size: 0.42, y: 0.36, x: 0.33 },
      { text: 'UNIVERSITY', size: 0.22, y: 0.7, x: 0.33 },
    ],
    seal: true,
  },
]

/** The whole building. `id` is what the shader highlights it by. */
export function createLaw(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(LAW.turn)
  front(model)
  porch(model, tiles)
  CORNERS.slice(1).forEach((from, i) => {
    const to = CORNERS[(i + 2) % CORNERS.length]
    // The corners go around with the building on one side.
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
    const length = Math.hypot(dx, dz)
    plain(model, from, to, [dz / length, -dx / length], 20 + i)
  })
  boards(model, ROOF)
  return SITE.finish(model, [ROOF], tiles, id)
}
