import * as THREE from 'three'
import { CANTEEN } from '../data/campus'
import { PAINT, Site, outlineOf, type Sign } from './facade'
import { Model, V } from './model'

/*
 * The canteen: an open hall on white posts under a gabled roof of metal sheets, with a row of food stalls along its
 * north side and long tables under the rest. After photographs on Google Maps, looked at for reference only.
 *
 * x runs along the hall, and z across it, but for a turn. Positions are in reference pixels from `CANTEEN.centre`, and
 * heights in world units.
 */

const PX = 0.1
const [WEST, NORTH, EAST, SOUTH] = [-44, -26, 44, 26]
const EAVES = 0.86
const RIDGE = 1.65
/** How far the roof reaches past the posts. */
const OVER = 3

const SHEET = new THREE.Color('#b4aca4')
const RIB = new THREE.Color('#9d958d')
const TABLE = new THREE.Color('#2f5f7a')
const CHAIR = new THREE.Color('#2b2c2e')
const BANNER = new THREE.Color('#c4473a')

const SITE = new Site(CANTEEN)
export const canteenTop = () => RIDGE + 0.15

export const CANTEEN_SIGNS: Sign[] = [
  {
    at: SITE.point((EAST + 0.7) * PX, 0.94, 0),
    wide: 1.8,
    high: 0.4,
    turn: SITE.facing(1, 0),
    ink: '#fdf6ea',
    lines: [
      { text: 'โรงอาหาร', size: 0.46, y: 0.3 },
      { text: 'CANTEEN', size: 0.34, y: 0.76 },
    ],
  },
]

const at = (x: number, y: number, z: number) => V(x * PX, y, z * PX)

/** A face that is seen from both sides. */
function sheet(model: Model, corners: THREE.Vector3[], out: THREE.Vector3, color: THREE.Color) {
  model.flat(corners, out, color)
  model.flat(corners, out.clone().negate(), color)
}

function roof(model: Model, trim: THREE.Color) {
  const [west, east, south] = [WEST - OVER, EAST + OVER, SOUTH + OVER]
  const low = EAVES - 0.06
  for (const way of [-1, 1]) {
    const edge = way * south
    sheet(model, [at(west, low, edge), at(east, low, edge), at(east, RIDGE, 0), at(west, RIDGE, 0)], V(0, south * PX, way * (RIDGE - low)).normalize(), SHEET)
    // The folds of the sheets, and the painted board along the eaves.
    for (let x = west + 2; x < east; x += 3) model.beam(at(x, low + 0.02, edge), at(x, RIDGE + 0.02, 0), 0.035, 0.025, RIB)
    model.beam(at(west, low, edge), at(east, low, edge), 0.06, 0.1, trim)
    for (const x of [west, east]) model.beam(at(x, low, edge), at(x, RIDGE, 0), 0.07, 0.1, trim)
  }
  model.beam(at(west, RIDGE + 0.03, 0), at(east, RIDGE + 0.03, 0), 0.12, 0.08, trim)
  // The white gables.
  for (const [x, way] of [[WEST, -1], [EAST, 1]]) {
    sheet(model, [at(x, EAVES, NORTH), at(x, EAVES, SOUTH), at(x, RIDGE - 0.08, 0)], V(way, 0, 0), PAINT.white)
    model.beam(at(x, EAVES, NORTH), at(x, EAVES, SOUTH), 0.09, 0.09, PAINT.white)
  }
}

/** The whole building. `id` is what the shader highlights it by. */
export function createCanteen(trim: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(CANTEEN.turn)
  model.slab(outlineOf([WEST - 1, NORTH - 1, EAST + 1, SOUTH + 1]), 0, 0.04, PAINT.paving)

  // Posts down both sides, and the beam that they carry.
  for (const z of [NORTH, 0, SOUTH]) {
    for (let x = WEST; x <= EAST; x += 11) {
      if (z === 0 && x !== WEST && x !== EAST) continue
      model.post(x * PX, z * PX, 0, EAVES, 0.12, PAINT.white)
    }
    if (z !== 0) model.beam(at(WEST, EAVES, z), at(EAST, EAVES, z), 0.1, 0.1, PAINT.white)
  }

  // The stalls: a white wall behind, and a counter and a dark hatch for each.
  model.slab(outlineOf([WEST, NORTH, EAST, NORTH + 1]), 0, EAVES, PAINT.white)
  for (let x = WEST + 2; x < EAST - 4; x += 12) {
    model.slab(outlineOf([x, NORTH + 1, x + 8, NORTH + 3.5]), 0.04, 0.34, PAINT.white)
    model.slab(outlineOf([x + 1, NORTH + 1, x + 7, NORTH + 1.3]), 0.38, 0.62, CHAIR)
    model.slab(outlineOf([x, NORTH + 1, x + 8, NORTH + 1.8]), 0.62, 0.76, BANNER)
  }

  // Long tables, with chairs on both sides.
  for (const z of [-10, 3, 16]) {
    for (let x = WEST + 6; x < EAST - 10; x += 15) {
      model.slab(outlineOf([x, z - 1.4, x + 11, z + 1.4]), 0.23, 0.27, TABLE)
      for (const leg of [x + 1, x + 10]) model.post(leg * PX, z * PX, 0.04, 0.23, 0.05, CHAIR)
      for (let seat = x + 1.5; seat < x + 11; seat += 4) {
        for (const off of [-3, 3]) {
          model.slab(outlineOf([seat - 0.8, z + off - 0.8, seat + 0.8, z + off + 0.8]), 0.13, 0.17, CHAIR)
          model.post(seat * PX, (z + off) * PX, 0.04, 0.13, 0.04, CHAIR)
        }
      }
    }
  }

  roof(model, trim)
  // The banner across the end that faces the road, clear of the beam behind it.
  const x = EAST + 0.6
  sheet(model, [at(x, 0.75, -12), at(x, 0.75, 12), at(x, 1.13, 12), at(x, 1.13, -12)], V(1, 0, 0), BANNER)
  return SITE.finish(model, [], trim, id)
}
