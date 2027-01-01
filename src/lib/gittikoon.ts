import * as THREE from 'three'
import { GITTIKOON } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, outlineOf, type Point, type Roof, type Sign } from './facade'
import { Model, V } from './model'
import { solar } from './solar'

/*
 * The Gittikoon (GK) Building: two storeys of open galleries, a ramp along the front, and wide steps up between its two
 * wings. After pictures from the road and from above on Google Maps, looked at for reference only. The back is a guess.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from `GITTIKOON.centre`, and
 * heights in world units.
 */

const PX = 0.1
const FLOOR = 0.98
const EAVES = 1.95
/** How far the rooms stand back behind the gallery posts, in reference pixels. */
const DEEP = 4

const BRICK = new THREE.Color('#9c5a41')
const DARK = new THREE.Color('#3a332e')
const CONCRETE = new THREE.Color('#a9a49b')

/** The east and the west wing: west, north, east and south walls. */
const WINGS: number[][] = [
  [-6, -34, 114, 6],
  [-84, -7, -20, 37],
]

const roofOf = (wing: number[]): Roof => ({ edge: eavesAround(outlineOf(wing), 0.55), eaves: EAVES, slope: 0.4 })
const ROOFS = WINGS.map(roofOf)

const SITE = new Site(GITTIKOON)
export const gittikoonTop = (at: MapPoint) => SITE.top(ROOFS, at)

export const GITTIKOON_SIGNS: Sign[] = [
  {
    at: SITE.point(7 * PX, 1.79, -40.6 * PX - 0.015),
    wide: 1.9,
    high: 0.58,
    turn: SITE.facing(0, -1),
    ink: '#2b2a27',
    lines: [
      { text: 'กิตติคุณ', size: 0.42, y: 0.3 },
      { text: 'GITTIKOON  GK', size: 0.3, y: 0.74 },
    ],
  },
]

type Way = 'north' | 'east' | 'south' | 'west'
const OUT: Record<Way, Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/** One wall, between two points in reference pixels. */
const wall = (model: Model, [x0, z0]: Point, [x1, z1]: Point, way: Way, seed: number) =>
  new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], OUT[way], seed)

const spot = (x: number, y: number, z: number) => V(x * PX, y, z * PX)

const slab = (model: Model, box: number[], y0: number, y1: number, color: THREE.Color) =>
  model.slab(outlineOf(box), y0, y1, color)

/** Posts, a white rail upstairs, and doors and louvres behind. */
function gallery(front: Side, rooms: Side) {
  const { half, model } = rooms
  const count = Math.max(1, Math.round((half * 2) / 0.95))
  const width = (half * 2) / count
  rooms.panel(-half, half, 0, EAVES, 0, PAINT.white)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    for (const y of [0, FLOOR]) {
      rooms.panel(u - width * 0.36, u - width * 0.06, y, y + 0.62, 0.012, DARK)
      rooms.glass(u + width * 0.06, u + width * 0.38, y + 0.28, y + 0.62, 0.012, 2)
      rooms.panel(u - width * 0.4, u + width * 0.4, y + 0.68, y + 0.82, 0.012, DARK)
    }
  }
  for (let i = 0; i <= count; i++) {
    const at = front.at(-front.half + (i * front.half * 2) / count, 0, -0.07)
    model.post(at.x, at.z, 0, EAVES, 0.11, PAINT.white)
  }
  front.block(-front.half, front.half, FLOOR - 0.1, FLOOR + 0.02, -0.14, 0.03, PAINT.white)
  front.block(-front.half, front.half, FLOOR + 0.12, FLOOR + 0.36, -0.06, 0.02, PAINT.white)
}

/** One wing: galleries along its long sides, and brick at its ends. */
function wing(model: Model, [west, north, east, south]: number[], seed: number) {
  gallery(wall(model, [east, north], [west, north], 'north', seed), wall(model, [east, north + DEEP], [west, north + DEEP], 'north', seed))
  gallery(wall(model, [west, south], [east, south], 'south', seed + 1), wall(model, [west, south - DEEP], [east, south - DEEP], 'south', seed + 1))
  for (const [from, to, way] of [
    [[west, north], [west, south], 'west'],
    [[east, south], [east, north], 'east'],
  ] as [Point, Point, Way][]) {
    const end = wall(model, from, to, way, seed + 2)
    end.panel(-end.half, end.half, 0, FLOOR - 0.1, 0, PAINT.white)
    end.panel(-end.half, end.half, FLOOR - 0.1, EAVES, 0, BRICK)
    end.glass(-0.5, 0.5, FLOOR + 0.3, FLOOR + 0.68, 0.015, 3)
  }
}

/** The ramp that comes down from the upper gallery, and doubles back. */
function ramp(model: Model) {
  for (const [z, x0, x1, y0, y1] of [
    [-38.5, -3, 72, FLOOR, 0.5],
    [-44, 72, 4, 0.5, 0.03],
  ]) {
    model.beam(spot(x0, y0 - 0.05, z), spot(x1, y1 - 0.05, z), 0.48, 0.1, CONCRETE, V(0, 0, 1))
    model.beam(spot(x0, y0 + 0.14, z - 2.6), spot(x1, y1 + 0.14, z - 2.6), 0.07, 0.3, PAINT.white, V(0, 0, 1))
    for (let t = 0; t <= 1; t += 0.2) {
      const [x, y] = [THREE.MathUtils.lerp(x0, x1, t), THREE.MathUtils.lerp(y0, y1, t)]
      if (y > 0.15) model.post(x * PX, z * PX, 0, y - 0.1, 0.09, PAINT.white)
    }
  }
}

/** The wide steps up from the road, between the wings, with white rails. */
function steps(model: Model) {
  const [west, east, foot, head] = [-19, -7, -62, -34]
  const count = 10
  for (let k = 0; k < count; k++) {
    const z = foot + ((head - foot) * k) / count
    slab(model, [west, z, east, head], 0, (FLOOR * (k + 1)) / count, CONCRETE)
  }
  // The landing that both wings open off.
  slab(model, [-20, -34, -6, -2], FLOOR - 0.1, FLOOR, CONCRETE)
  for (const x of [west - 0.6, east + 0.6]) {
    model.beam(spot(x, 0.34, foot), spot(x, FLOOR + 0.34, head), 0.05, 0.05, PAINT.white)
    for (let k = 0; k <= 4; k++) {
      const [z, y] = [foot + ((head - foot) * k) / 4, (FLOOR * k) / 4]
      model.post(x * PX, z * PX, 0, y + 0.36, 0.09, PAINT.white)
    }
  }
}

/** The whole building. `id` is what the shader highlights it by. */
export function createGittikoon(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(GITTIKOON.turn)
  WINGS.forEach((each, i) => wing(model, each, 921 + i * 3))
  ramp(model)
  steps(model)
  // The board that the name stands on, along the edge of the roof, which would cover it further in.
  slab(model, [-3, -40.6, 17, -39.4], 1.5, 2.08, PAINT.white)
  // Panels at the west end of the west wing.
  solar(model, SITE, ROOFS[1], ROOFS, [[-8.9, -1.3, -5.2, 1.5, 'north']])
  for (const roof of ROOFS) boards(model, roof, PAINT.timber, 0.07)
  return SITE.finish(model, ROOFS, tiles, id)
}
