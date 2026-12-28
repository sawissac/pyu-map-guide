import * as THREE from 'three'
import { EC } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, outlineOf, type Point, type Roof } from './facade'
import { Model, UP, V } from './model'

/*
 * The EC Building, the Eksampan Building, with the church in it. What it is made of and how it looks is after pictures
 * of its front, its carport and its roof from above on Google Maps, which were looked at for reference only. The north
 * and east sides are a guess.
 *
 * x runs to the east and z to the south, but for a slight turn. Positions are in reference pixels from `EC.centre`, and
 * heights in world units.
 */

const PX = 0.1
/** Height of the upper floor, which the balcony and the porch are level with. */
const FLOOR = 0.72
const EAVES = 1.95
const SLOPE = 0.36
/** How far the eaves stand out from the walls. */
const OVER = 0.45

const RAIL = new THREE.Color('#70767c')
const CARPORT_ROOF = new THREE.Color('#8b6e62')
const CARS = [new THREE.Color('#c5c9ce'), new THREE.Color('#3b4047'), new THREE.Color('#e4e4df')]

const MAIN_ROOF: Roof = { edge: eavesAround(outlineOf([-46, -39, 48, 35, 20, 4]), OVER), eaves: EAVES, slope: SLOPE }
const ROOFS = [MAIN_ROOF]

const SITE = new Site(EC)
export const ecTop = (at: MapPoint) => SITE.top(ROOFS, at)

type Way = 'north' | 'east' | 'south' | 'west'
const OUT: Record<Way, Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/** One wall, between two points in reference pixels. */
const wall = (model: Model, [x0, z0]: Point, [x1, z1]: Point, way: Way, seed: number) =>
  new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], OUT[way], seed)

/** A spot on the plot, with x and z in reference pixels. */
const spot = (x: number, y: number, z: number) => V(x * PX, y, z * PX)

/** A level floor or block over a rectangle. */
const slab = (model: Model, [x0, z0, x1, z1]: number[], y0: number, y1: number, color: THREE.Color) =>
  model.slab(outlineOf([x0, z0, x1, z1]), y0, y1, color)

/** Two storeys of white wall with square pillars: openings below, and curtained windows under a dark strip above. */
function storeys(side: Side, ground = true) {
  const { half } = side
  const count = Math.max(1, Math.round((half * 2) / 1.05))
  const width = (half * 2) / count
  side.panel(-half, half, 0, EAVES, 0, PAINT.white)
  side.block(-half, half, FLOOR - 0.12, FLOOR + 0.03, 0, 0.07, PAINT.shade)
  side.block(-half, half, EAVES - 0.2, EAVES - 0.1, 0, 0.06, PAINT.white)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    const span = Math.min(0.36, width * 0.36)
    side.block(u - span - 0.04, u + span + 0.04, FLOOR + 0.24, FLOOR + 0.84, -0.02, 0.025, PAINT.shade)
    side.glass(u - span, u + span, FLOOR + 0.28, FLOOR + 0.8, 0.03, 3)
    side.panel(u - span, u + span, FLOOR + 0.9, FLOOR + 1.01, 0.012, PAINT.frame)
    if (ground && i % 2 === 0) side.panel(u - span, u + span, 0.04, FLOOR - 0.2, 0.012, PAINT.frame)
  }
  for (let i = 0; i <= count; i++) side.block(-half + i * width - 0.05, -half + i * width + 0.05, 0, EAVES - 0.1, 0, 0.09, PAINT.white)
}

/** The walls of the two wings. */
function walls(model: Model) {
  storeys(wall(model, [48, -39], [-46, -39], 'north', 501))
  storeys(wall(model, [48, 35], [48, -39], 'east', 502))
  storeys(wall(model, [20, 35], [48, 35], 'south', 503))
  storeys(wall(model, [20, 4], [20, 35], 'west', 504))
  storeys(wall(model, [-46, -39], [-46, 4], 'west', 505))
  storeys(wall(model, [11, 4], [20, 4], 'south', 506))

  // The front, behind the balcony: wooden doors and curtained windows.
  const front = wall(model, [-46, 4], [11, 4], 'south', 507)
  const { half } = front
  front.panel(-half, half, 0, EAVES, 0, PAINT.white)
  front.panel(-half, half, 0.02, FLOOR - 0.1, 0.012, PAINT.coping)
  const bays = 6
  for (let i = 0; i < bays; i++) {
    const u = -half + ((i + 0.5) * half * 2) / bays
    if (i === 2 || i === 4) front.panel(u - 0.3, u + 0.3, FLOOR, FLOOR + 0.82, 0.02, PAINT.door)
    else front.glass(u - 0.32, u + 0.32, FLOOR + 0.2, FLOOR + 0.82, 0.02, 3)
    front.panel(u - 0.38, u + 0.38, FLOOR + 0.9, FLOOR + 1.02, 0.02, PAINT.frame)
  }
}

/** The porch in the middle of the front, under a gable that runs back into the roof. */
function porch(model: Model, tiles: THREE.Color) {
  const [west, east, south] = [-23, 11, 15]
  const [middle, half] = [((west + east) / 2) * PX, ((east - west) / 2) * PX + 0.3]
  const ridge = EAVES + SLOPE * half
  const front = south * PX + 0.3
  const eavesZ = 4 * PX + OVER
  const back = eavesZ - half
  for (const s of [-1, 1]) {
    const edge = middle + s * half
    const face = [V(middle, ridge, front), V(edge, EAVES, front), V(edge, EAVES, eavesZ), V(middle, ridge, back)]
    model.flat(face.map((p) => p.clone().add(V(0, 0.02, 0))), UP, tiles, model.tiles(s, 0))
    model.flat(face.map((p) => p.clone().add(V(0, -0.08, 0))), V(0, -1, 0), PAINT.shade)
    model.beam(V(middle, ridge - 0.08, front), V(edge, EAVES - 0.08, front), 0.1, 0.18, PAINT.white, V(0, 0, 1))
    model.beam(V(edge, EAVES - 0.08, front), V(edge, EAVES - 0.08, eavesZ), 0.1, 0.18, PAINT.white)
  }
  model.beam(V(middle, ridge + 0.05, front), V(middle, ridge + 0.05, back), 0.13, 0.08, tiles.clone().multiplyScalar(1.1))
  const z = south * PX - 0.1
  model.flat([V(west * PX, EAVES - 0.05, z), V(east * PX, EAVES - 0.05, z), V(middle, ridge - 0.14, z)], V(0, 0, 1), PAINT.white)
  model.beam(V(west * PX, EAVES - 0.1, z), V(east * PX, EAVES - 0.1, z), 0.14, 0.18, PAINT.white)
  for (const x of [west + 1, east - 1]) model.post(x * PX, z, 0, EAVES - 0.1, 0.14, PAINT.white)
}

/** The balcony along the west half of the front, round the corner, with its solid white wall and square columns. */
function balcony(model: Model) {
  const deck = FLOOR - 0.14
  slab(model, [-53, 4, -23, 15], deck, FLOOR, PAINT.shade)
  slab(model, [-53, -16, -46, 4], deck, FLOOR, PAINT.shade)
  slab(model, [-23, 4, 11, 15], deck, FLOOR, PAINT.shade)
  for (const [x, z] of [[-52, 14], [-38, 14], [-52, -2], [-52, -15], [-8, 14]]) model.post(x * PX, z * PX, 0, deck, 0.16, PAINT.white)

  // The parapet, open where the ramp and the stairs come up.
  const top = FLOOR + 0.34
  slab(model, [-53, -16, -52.3, 15], FLOOR, top, PAINT.white)
  slab(model, [-52.3, -16, -46, -15.3], FLOOR, top, PAINT.white)
  slab(model, [-52.3, 14.3, -23, 15], FLOOR, top, PAINT.white)
  slab(model, [-8, 14.3, 11, 15], FLOOR, top, PAINT.white)
  for (let x = -49; x < -24; x += 8) slab(model, [x, 15, x + 1.2, 15.4], deck, top, PAINT.shade)

  // Columns up to the roof, and the white beam ends that stick out over them.
  for (const [x, z] of [[-50, 6], [-37, 6], [-24, 6], [-50, -12]]) model.post(x * PX, z * PX, FLOOR, EAVES - 0.05, 0.13, PAINT.white)
  for (const x of [-46, -37, -24, 20, 47]) model.beam(spot(x, EAVES - 0.14, -38), spot(x, EAVES - 0.14, -46), 0.16, 0.16, PAINT.white)
  for (const x of [-50, -37]) model.beam(spot(x, EAVES - 0.14, 3), spot(x, EAVES - 0.14, 11), 0.18, 0.18, PAINT.white)
  model.beam(spot(-37, FLOOR + 0.45, 6), spot(-33, EAVES - 0.15, 8), 0.05, 0.05, PAINT.shade)
}

/** A flight that climbs along the front between two places, with a rail on both sides. */
function stairs(model: Model) {
  const [top, foot, near, far] = [-8, 14, 15.4, 21]
  slab(model, [-24, 15, top, far], FLOOR - 0.12, FLOOR, PAINT.shade)
  model.post(-23 * PX, (far - 1) * PX, 0, FLOOR - 0.12, 0.14, PAINT.white)
  const steps = 9
  for (let k = 0; k < steps; k++) {
    const x = top + ((foot - top) * k) / steps
    slab(model, [x, near, x + (foot - top) / steps, far], 0, FLOOR - ((k + 1) * FLOOR) / (steps + 1), PAINT.plinth)
  }
  for (const z of [near, far]) {
    model.beam(spot(top, FLOOR + 0.3, z), spot(foot, 0.36, z), 0.035, 0.035, RAIL)
    model.beam(spot(-22, FLOOR + 0.3, z === near ? far : z), spot(top, FLOOR + 0.3, z === near ? far : z), 0.035, 0.035, RAIL)
    for (const t of [0, 0.33, 0.66, 1]) {
      const x = THREE.MathUtils.lerp(top, foot, t)
      const y = THREE.MathUtils.lerp(FLOOR, 0.06, t)
      model.beam(spot(x, y - 0.06, z), spot(x, y + 0.3, z), 0.03, 0.03, RAIL, V(1, 0, 0))
    }
  }
}

/** One run of the ramp, between two low white walls. */
function run(model: Model, [x0, y0]: Point, [x1, y1]: Point, z0: number, z1: number) {
  model.flat([spot(x0, y0, z0), spot(x1, y1, z0), spot(x1, y1, z1), spot(x0, y0, z1)], UP, PAINT.paving)
  for (const [z, out] of [[z0, -1], [z1, 1]]) {
    const face = [spot(x0, 0, z), spot(x1, 0, z), spot(x1, y1 + 0.18, z), spot(x0, y0 + 0.18, z)]
    model.flat(face, V(0, 0, out), PAINT.white)
    model.flat(face, V(0, 0, -out), PAINT.shade)
    model.beam(spot(x0, y0 + 0.18, z), spot(x1, y1 + 0.18, z), 0.08, 0.04, PAINT.white)
    model.beam(spot(x0, y0 + 0.3, z), spot(x1, y1 + 0.3, z), 0.025, 0.025, PAINT.frame)
    for (const t of [0.1, 0.5, 0.9]) {
      const at = spot(x0, y0 + 0.18, z).lerp(spot(x1, y1 + 0.18, z), t)
      model.beam(at, at.clone().add(V(0, 0.12, 0)), 0.02, 0.02, PAINT.frame, V(1, 0, 0))
    }
  }
}

/** The ramp to the balcony, there and back. */
function ramp(model: Model) {
  const half = FLOOR / 2
  run(model, [-22, 0.02], [-52, half], 23, 28)
  run(model, [-52, half], [-24, FLOOR], 15.6, 20.6)
  slab(model, [-59, 15.6, -52, 28], 0, half, PAINT.paving)
  slab(model, [-59.6, 15.6, -59, 28], 0, half + 0.2, PAINT.white)
}

/** The lamp with two globes and the small board on the lawn before the front. */
function lawn(model: Model) {
  const [x, z] = [2.4, 2.9]
  model.column(x, z, 0, 0.9, 0.035, RAIL)
  model.beam(V(x - 0.2, 0.9, z), V(x + 0.2, 0.9, z), 0.04, 0.04, RAIL)
  for (const s of [-1, 1]) {
    model.column(x + s * 0.2, z, 0.9, 1.08, 0.09, PAINT.lamp)
    model.level(Array.from({ length: 12 }, (_, i): Point => [x + s * 0.2 + Math.cos((i / 6) * Math.PI) * 0.09, z + Math.sin((i / 6) * Math.PI) * 0.09]), 1.08, 'above', PAINT.lamp)
  }
  model.post(-6.6, 5, 0, 0.3, 0.04, RAIL)
  model.beam(V(-6.82, 0.36, 5), V(-6.38, 0.36, 5), 0.04, 0.2, PAINT.white)
}

/** A car that faces west, its middle in reference pixels. */
function car(model: Model, x: number, z: number, color: THREE.Color) {
  slab(model, [x - 6, z - 2.6, x + 6, z + 2.6], 0.09, 0.27, color)
  slab(model, [x - 2.2, z - 2.4, x + 3.6, z + 2.4], 0.27, 0.43, PAINT.glass)
  slab(model, [x - 1.6, z - 2.45, x + 3.7, z + 2.45], 0.43, 0.46, color)
  for (const along of [-4, 4]) {
    for (const across of [-2.6, 2.6]) slab(model, [x + along - 1.1, z + across - 0.5, x + along + 1.1, z + across + 0.5], 0, 0.16, PAINT.frame)
  }
}

/** The long carport south of the east wing: thin white posts under a low roof of corrugated sheets. */
function carport(model: Model) {
  const [west, east, north, south] = [32, 55, 52, 102]
  const [middle, eaves, ridge] = [(west + east) / 2, 0.78, 1.04]
  slab(model, [west - 1, north, east + 1, south], -0.05, 0.02, PAINT.coping)
  for (let z = north + 2; z <= south - 2; z += 11.5) {
    for (const x of [west + 1.5, east - 1.5]) model.post(x * PX, z * PX, 0, eaves, 0.06, PAINT.white)
    model.beam(spot(west + 1.5, eaves, z), spot(east - 1.5, eaves, z), 0.05, 0.07, PAINT.timber)
  }
  for (const s of [-1, 1]) {
    const edge = s < 0 ? west : east
    const face = [spot(edge, eaves, north), spot(edge, eaves, south), spot(middle, ridge, south), spot(middle, ridge, north)]
    model.flat(face.map((p) => p.clone().add(V(0, 0.04, 0))), UP, CARPORT_ROOF)
    model.flat(face, V(0, -1, 0), PAINT.timber)
    for (let z = north + 2; z < south; z += 3) {
      model.beam(spot(edge, eaves + 0.05, z), spot(middle, ridge + 0.05, z), 0.05, 0.025, CARPORT_ROOF.clone().multiplyScalar(0.84))
    }
  }
  for (const z of [north, south]) {
    model.flat([spot(west, eaves, z), spot(east, eaves, z), spot(middle, ridge, z)], V(0, 0, z === north ? -1 : 1), PAINT.timber)
  }
  ;[62, 76, 91].forEach((z, i) => car(model, middle, z, CARS[i]))
}

/** The whole building. `id` is what the shader highlights it by. */
export function createEc(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(EC.turn)
  walls(model)
  porch(model, tiles)
  balcony(model)
  stairs(model)
  ramp(model)
  lawn(model)
  carport(model)
  boards(model, MAIN_ROOF, PAINT.white, 0.14)
  return SITE.finish(model, ROOFS, tiles, id)
}
