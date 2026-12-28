import * as THREE from 'three'
import { PANYAJARN } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, outlineOf, type Point, type Roof, type Sign } from './facade'
import { Model, UP, V } from './model'

/*
 * The Panyajarn Building. What it is made of and how it looks is after pictures of its north front and its roof from
 * above on Google Maps, which were looked at for reference only. The other sides are a guess.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from `PANYAJARN.centre`, and
 * heights in world units.
 */

const PX = 0.1
/** Height of the upper floor, and of the eaves of the two-storey front. */
const FLOOR = 1.02
const EAVES = 2.1
/** The two-storey wing, and where the entrance is along its front. */
const [WEST, EAST, FRONT, BACK] = [-54, 22, 4, 33]
const ENTRANCE = -16

const DARK_BRICK = new THREE.Color('#6b3b30')
const BRICK = new THREE.Color('#8c4a39')
const TIMBER = new THREE.Color('#4c2f27')
const PINK_TILE = new THREE.Color('#b0685a')

const roof = (walls: number[], eaves: number, over = 0.35, tiles?: THREE.Color): Roof => ({ edge: eavesAround(outlineOf(walls), over), eaves, slope: 0.4, tiles })

const MAIN_ROOF = roof([WEST, FRONT + 1, EAST, BACK], EAVES)
const WEST_ROOF = roof([-74, 2, -54, 32], 1.35)
const HOUSE_ROOF = roof([23, -52, 80, -24], 1.05)
const BACK_PORCH_ROOF = roof([-35, 33, -15, 52], 1.15, 0.25, PINK_TILE)
const ROOFS = [MAIN_ROOF, WEST_ROOF, HOUSE_ROOF, BACK_PORCH_ROOF]

const SITE = new Site(PANYAJARN)
export const panyajarnTop = (at: MapPoint) => SITE.top(ROOFS, at)

/** Where the white letters stand, at the east end of the car park. */
const LETTERS = -97

const letters = (text: string, x: number, y: number, wide: number, high: number): Sign[] =>
  // A grey copy a little behind gives the letters some depth.
  [
    { back: 0.03, ink: '#8d949b', glow: 0.1 },
    { back: 0, ink: '#ffffff', glow: 0.45 },
  ].map(({ back, ink, glow }) => ({
    at: SITE.point(x * PX, y, LETTERS * PX + back),
    wide,
    high,
    turn: SITE.facing(0, -1),
    ink,
    glow,
    lines: [{ text, size: 0.9, y: 0.52 }],
  }))

export const PANYAJARN_SIGNS: Sign[] = [...letters('Beloved', 49, 0.5, 1.7, 0.45), ...letters('PYU', 31, 0.48, 1.7, 0.78)]

type Way = 'north' | 'east' | 'south' | 'west'
const OUT: Record<Way, Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/** One wall, between two points in reference pixels. */
const wall = (model: Model, [x0, z0]: Point, [x1, z1]: Point, way: Way, seed: number) =>
  new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], OUT[way], seed)

const spot = (x: number, y: number, z: number) => V(x * PX, y, z * PX)

const slab = (model: Model, [x0, z0, x1, z1]: number[], y0: number, y1: number, color: THREE.Color) =>
  model.slab(outlineOf([x0, z0, x1, z1]), y0, y1, color)

/** A storey of brick over a white band, with a window in a white frame in each bay. */
function brick(side: Side, y0: number, y1: number, color = BRICK) {
  const { half } = side
  const count = Math.max(1, Math.round((half * 2) / 1.05))
  const width = (half * 2) / count
  side.panel(-half, half, y0, y1, 0, color)
  side.block(-half, half, y0, y0 + 0.2, 0, 0.05, PAINT.white)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    const span = Math.min(0.34, width * 0.34)
    side.block(u - span - 0.035, u + span + 0.035, y0 + 0.34, y0 + 0.74, -0.02, 0.025, PAINT.white)
    side.glass(u - span, u + span, y0 + 0.37, y0 + 0.71, 0.03, 4)
  }
}

/** The front: a deep white beam on top, braces before dark brick upstairs, and round columns below. */
function front(model: Model) {
  const gap = 9
  for (const [west, east] of [[WEST, ENTRANCE - gap], [ENTRANCE + gap, EAST]]) {
    const upper = wall(model, [east, FRONT + 2], [west, FRONT + 2], 'north', 601)
    const { half } = upper
    upper.panel(-half, half, FLOOR, EAVES + 0.05, 0, DARK_BRICK)
    const proud = 0.26
    const brace = (u0: number, y0: number, u1: number, y1: number) =>
      model.beam(upper.at(u0, y0, proud), upper.at(u1, y1, proud), 0.09, 0.1, PAINT.white, upper.at(0, 0, 1).sub(upper.at(0, 0, 0)))
    for (const u of [-half + 0.05, -half / 2, 0, half / 2, half - 0.05]) brace(u, FLOOR, u, EAVES)
    brace(0, EAVES - 0.02, -half + 0.1, FLOOR + 0.1)
    brace(0, EAVES - 0.02, half - 0.1, FLOOR + 0.1)
    // The outside parts of two air conditioners.
    upper.machine(-half * 0.25, FLOOR + 0.14, 0)
    upper.machine(half * 0.7, FLOOR + 0.14, 0)

    brick(wall(model, [east, FRONT + 4], [west, FRONT + 4], 'north', 602), 0, FLOOR)
    for (const x of [west + 1, (west + east) / 2, east - 1]) model.column(x * PX, FRONT * PX - 0.12, 0, FLOOR, 0.09, PAINT.white)
  }
  // The floor between the storeys, and the beam along the top.
  slab(model, [WEST, FRONT - 3, EAST, FRONT + 4], FLOOR - 0.16, FLOOR + 0.02, PAINT.white)
  slab(model, [WEST - 2, FRONT - 5, EAST + 2, FRONT - 2], EAVES - 0.02, EAVES + 0.34, PAINT.white)
}

/** The entrance, under a steep dark gable that stands above the white beam. */
function entrance(model: Model, tiles: THREE.Color) {
  const [half, eaves, peak] = [1.25, 1.35, 2.95]
  const [x, z] = [ENTRANCE * PX, FRONT * PX - 0.52]
  const back = FRONT * PX + 1.2
  model.flat([V(x - half + 0.2, eaves + 0.08, z + 0.1), V(x + half - 0.2, eaves + 0.08, z + 0.1), V(x, peak - 0.18, z + 0.1)], V(0, 0, -1), DARK_BRICK)
  for (const s of [-1, 1]) {
    const edge = x + s * half
    const face = [V(x, peak, z), V(edge, eaves, z), V(edge, eaves, back), V(x, peak, back)]
    model.flat(face.map((p) => p.clone().add(V(0, 0.03, 0))), V(s, 1, 0), tiles, model.tiles(s, 0))
    model.flat(face, V(-s, -1, 0), TIMBER)
    model.beam(V(x, peak, z), V(edge + s * 0.08, eaves - 0.06, z), 0.1, 0.15, TIMBER, V(0, 0, 1))
  }
  model.beam(V(x, peak + 0.04, z), V(x, peak + 0.04, back), 0.12, 0.08, TIMBER)
  model.post(x, z + 0.04, peak - 0.3, peak - 0.14, 0.1, PAINT.shade)

  const door = wall(model, [ENTRANCE + 9, FRONT + 3], [ENTRANCE - 9, FRONT + 3], 'north', 603)
  door.panel(-door.half, door.half, 0, eaves, 0, PAINT.white)
  door.glass(-door.half + 0.12, door.half - 0.12, 0.2, FLOOR - 0.2, 0.012, 6)
  for (const s of [-1, 1]) model.column(x + s * 0.95, z + 0.2, 0, eaves + 0.1, 0.1, PAINT.white)
  // Brick steps.
  for (let k = 0; k < 3; k++) slab(model, [ENTRANCE - 8, FRONT - 8 + k * 2, ENTRANCE + 8, FRONT + 3], 0, 0.06 * (k + 1), BRICK)
}

/** The sides and back of the two-storey wing, and the lower parts around it. */
function wings(model: Model) {
  for (const [from, to, way] of [
    [[WEST, BACK], [WEST, FRONT + 4], 'west'],
    [[EAST, FRONT + 4], [EAST, BACK], 'east'],
    [[WEST, BACK], [EAST, BACK], 'south'],
  ] as [Point, Point, Way][]) {
    const side = wall(model, from, to, way, 604)
    brick(side, 0, FLOOR)
    brick(side, FLOOR, EAVES)
  }

  // The low wing at the west end, with a red sheet on its roof.
  brick(wall(model, [-74, 32], [-74, 2], 'west', 605), 0, WEST_ROOF.eaves)
  brick(wall(model, [-54, 2], [-74, 2], 'north', 606), 0, WEST_ROOF.eaves)
  brick(wall(model, [-74, 32], [-54, 32], 'south', 607), 0, WEST_ROOF.eaves)
  model.flat([spot(-64, 2.02, 2), spot(-57, 2.02, 2), spot(-57, 1.75, -3), spot(-64, 1.75, -3)], UP, new THREE.Color('#c8463a'))

  // The porch at the back, and the flat roof beside it.
  for (const x of [-33, -17]) for (const z of [40, 50]) model.post(x * PX, z * PX, 0, BACK_PORCH_ROOF.eaves, 0.1, PAINT.white)
  slab(model, [-15, 33, 24, 43], 0.86, 1, PAINT.stucco)
  for (const x of [-4, 10, 22]) model.post(x * PX, 42 * PX, 0, 0.86, 0.09, PAINT.white)
}

/** The low house east of the front, with a white shed against it. */
function house(model: Model) {
  for (const [from, to, way] of [
    [[80, -52], [23, -52], 'north'],
    [[80, -24], [80, -52], 'east'],
    [[23, -24], [80, -24], 'south'],
    [[23, -52], [23, -24], 'west'],
  ] as [Point, Point, Way][]) {
    brick(wall(model, from, to, way, 608), 0, HOUSE_ROOF.eaves)
  }
  slab(model, [56, -58, 68, -52], 0, 0.72, PAINT.white)
  slab(model, [55.5, -59, 68.5, -52], 0.72, 0.78, PAINT.coping)
}

/** The stands of the white letters in the car park. */
function stands(model: Model) {
  slab(model, [21, LETTERS - 1.6, 59, LETTERS + 1.6], 0, 0.09, PAINT.white)
  for (let x = 41; x <= 57; x += 2.6) model.post(x * PX, LETTERS * PX + 0.07, 0.09, 0.34, 0.025, PAINT.frame)
  model.beam(spot(40, 0.34, LETTERS + 0.7), spot(58, 0.34, LETTERS + 0.7), 0.03, 0.03, PAINT.frame)
}

/** The whole building. `id` is what the shader highlights it by. */
export function createPanyajarn(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(PANYAJARN.turn)
  front(model)
  entrance(model, tiles)
  wings(model)
  house(model)
  stands(model)
  for (const each of ROOFS) boards(model, each, PAINT.white, 0.1)
  return SITE.finish(model, ROOFS, tiles, id)
}
