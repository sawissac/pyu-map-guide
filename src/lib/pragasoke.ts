import * as THREE from 'three'
import { PRAGASOKE } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, gable, outlineOf, type Point, type Roof, type Sign } from './facade'
import { Model, V } from './model'

/*
 * The Pragasoke (PS) Building. What it is made of and how it looks is after pictures of its north front and its roof
 * from above on Google Maps, which were looked at for reference only. The other sides are a guess.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from `PRAGASOKE.centre`, and
 * heights in world units.
 */

const PX = 0.1
/** Height of the upper floor, and of the eaves of the lower parts and of the taller west wing. */
const FLOOR = 1.02
const EAVES = 2.35
const HIGH = 2.85

const BRICK = new THREE.Color('#99583d')
const TIMBER = new THREE.Color('#6d4330')
const FASCIA = new THREE.Color('#b7a074')
const YELLOW = new THREE.Color('#dcc373')
const DARK = new THREE.Color('#2f2a27')

const WEST_ROOF: Roof = { edge: eavesAround(outlineOf([-78, -44, -22, 58]), 0.8), eaves: HIGH, slope: 0.36 }
/** The east wing and the middle, which runs on into the taller west wing. */
const EAST_ROOF: Roof = { edge: eavesAround(outlineOf([18, -44, 74, 60, -38, -11]), 0.8), eaves: EAVES, slope: 0.36, into: [-1, 0] }
/** The covered way to the door, on columns before the west wing. */
const PORCH_ROOF: Roof = { edge: eavesAround(outlineOf([-90, -66, -54, -44]), 0.25), eaves: 1.3, slope: 0.45 }
const ROOFS = [WEST_ROOF, EAST_ROOF, PORCH_ROOF]

const SITE = new Site(PRAGASOKE)
export const pragasokeTop = (at: MapPoint) => SITE.top(ROOFS, at)

export const PRAGASOKE_SIGNS: Sign[] = [
  {
    // On the edge of the roof: the eaves are so deep that they would cover it on the wall.
    at: SITE.point(-50 * PX, 2.41, -44 * PX - 0.88),
    wide: 1.7,
    high: 0.8,
    turn: SITE.facing(0, -1),
    ink: '#2f2a22',
    lines: [
      { text: 'ประกาศก', size: 0.31, y: 0.23 },
      { text: 'PRAGASOK', size: 0.22, y: 0.55 },
      { text: 'PS', size: 0.22, y: 0.83 },
    ],
  },
]

type Way = 'north' | 'east' | 'south' | 'west'
const OUT: Record<Way, Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/** One wall, between two points in reference pixels. */
const wall = (model: Model, [x0, z0]: Point, [x1, z1]: Point, way: Way, seed: number) =>
  new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], OUT[way], seed)

/** White plaster below with pilasters, a white balcony with gaps in its rail, and brick with timber posts above. */
function storeys(side: Side, eaves: number) {
  const { half } = side
  const count = Math.max(1, Math.round((half * 2) / 1.1))
  const width = (half * 2) / count
  side.panel(-half, half, 0, FLOOR, 0, PAINT.white)
  side.panel(-half, half, FLOOR, eaves, 0, BRICK)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    side.glass(u - width * 0.24, u + width * 0.24, 0.46, 0.66, 0.012, 2)
    side.glass(u - width * 0.26, u + width * 0.26, FLOOR + 0.3, FLOOR + 0.82, 0.012, 2)
  }
  for (let i = 0; i <= count; i++) {
    const u = -half + i * width
    side.block(u - 0.06, u + 0.06, 0, FLOOR - 0.1, 0, 0.07, PAINT.white)
    side.block(u - 0.04, u + 0.04, FLOOR, eaves, 0, 0.06, TIMBER)
  }
  // The balcony: its floor, a low wall, short slats and a rail on top.
  side.block(-half, half, FLOOR - 0.12, FLOOR, 0, 0.36, PAINT.white)
  side.block(-half, half, FLOOR, FLOOR + 0.16, 0.3, 0.36, PAINT.white)
  for (let u = -half + 0.1; u < half; u += 0.22) side.block(u - 0.035, u + 0.035, FLOOR + 0.16, FLOOR + 0.28, 0.31, 0.35, PAINT.white)
  side.block(-half, half, FLOOR + 0.28, FLOOR + 0.36, 0.3, 0.37, PAINT.white)
}

/** The whole building. `id` is what the shader highlights it by. */
export function createPragasoke(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(PRAGASOKE.turn)

  // The front: two wings that stand forward, and the set back middle between them.
  storeys(wall(model, [74, -44], [18, -44], 'north', 901), EAVES)
  storeys(wall(model, [18, -44], [18, -14], 'west', 902), EAVES)
  storeys(wall(model, [18, -14], [-22, -14], 'north', 903), EAVES)
  storeys(wall(model, [-22, -14], [-22, -44], 'east', 904), HIGH)
  // The sides and the back.
  storeys(wall(model, [74, 60], [74, -44], 'east', 905), EAVES)
  storeys(wall(model, [-78, 60], [74, 60], 'south', 906), EAVES)
  storeys(wall(model, [-78, -44], [-78, 60], 'west', 907), HIGH)

  // The front of the west wing: brick up to the roof, two slits, and a yellow panel for the name along the eaves.
  const front = wall(model, [-22, -44], [-78, -44], 'north', 908)
  front.panel(-front.half, front.half, 0, HIGH, 0, BRICK)
  front.panel(-front.half, front.half, 0, FLOOR, 0.012, PAINT.white)
  front.block(-0.95, 0.95, 1.98, 2.84, 0.74, 0.86, YELLOW)
  for (const u of [-1.5, 1.5]) front.glass(u - 0.14, u + 0.14, 1.5, 2.45, 0.015, 1)
  front.glass(-front.half + 0.4, front.half - 0.4, 0.1, 0.82, 0.03, 6)

  // The doorway at the back of the court.
  wall(model, [10, -14], [-14, -14], 'north', 909).panel(-0.6, 0.6, 0, 0.8, 0.02, DARK)

  for (const [x, z] of [[-90, -66], [-72, -66], [-54, -66], [-90, -48]]) model.column(x * PX, z * PX, 0, PORCH_ROOF.eaves, 0.1, PAINT.white)

  for (const [roof, from, to] of [
    [WEST_ROOF, [-22, -44], [-78, -44]],
    [EAST_ROOF, [74, -44], [18, -44]],
  ] as [Roof, Point, Point][]) {
    gable(wall(model, from, to, 'north', 910), 0, roof, tiles, { half: 1.1, d: -0.2, up: 0, overhang: 0.8, color: FASCIA })
  }
  // The deep tan boards under the eaves.
  for (const roof of [WEST_ROOF, EAST_ROOF]) boards(model, roof, FASCIA, 0.2)
  boards(model, PORCH_ROOF, PAINT.white, 0.07)
  model.beam(V(-9, 1.22, -4.4), V(-5.4, 1.22, -4.4), 0.1, 0.1, FASCIA)
  return SITE.finish(model, ROOFS, tiles, id)
}
