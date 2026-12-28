import * as THREE from 'three'
import { PETE_CAFE } from '../data/campus'
import { PAINT, Side, Site, outlineOf, type Point, type Sign } from './facade'
import { Model, UP, V } from './model'

/*
 * Pete Cafe: a small glass box on a brick base, under a flat roof edged with old planks of many colours, and an awning
 * on its west side. After photographs on Google Maps, looked at for reference only.
 *
 * x runs to the east and z to the south. Positions are in reference pixels from `PETE_CAFE.centre`, and heights in world
 * units.
 */

const PX = 0.1
const [WEST, NORTH, EAST, SOUTH] = [-12, -9, 12, 9]
const TOP = 1

const BRICK = new THREE.Color('#a4614a')
const BLACK = new THREE.Color('#222426')
const METAL = new THREE.Color('#77716a')
const LAMP = new THREE.Color('#e39a3c')
const PLANKS = ['#8d4438', '#6f4432', '#a35c48', '#7fae9e', '#5c3a2e', '#d9d2c3'].map((hex) => new THREE.Color(hex))

const SITE = new Site(PETE_CAFE)
export const peteCafeTop = () => 1.45

export const PETE_CAFE_SIGNS: Sign[] = [
  {
    at: SITE.point(9 * PX, 0.52, (SOUTH + 3.8) * PX),
    wide: 0.56,
    high: 0.86,
    turn: SITE.facing(0, 1),
    ink: '#f2f0ea',
    glow: 0.3,
    lines: [
      { text: 'Pete', size: 0.24, y: 0.22 },
      { text: 'Cafe', size: 0.24, y: 0.48 },
      { text: 'Coffee', size: 0.11, y: 0.76 },
    ],
  },
]

/** The whole building. `id` is what the shader highlights it by. */
export function createPeteCafe(_tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(PETE_CAFE.turn)
  const walls: [Point, Point, Point][] = [
    [[WEST, SOUTH], [EAST, SOUTH], [0, 1]],
    [[EAST, SOUTH], [EAST, NORTH], [1, 0]],
    [[EAST, NORTH], [WEST, NORTH], [0, -1]],
    [[WEST, NORTH], [WEST, SOUTH], [-1, 0]],
  ]
  walls.forEach(([[x0, z0], [x1, z1], out], n) => {
    const side = new Side(model, [x0 * PX, z0 * PX], [x1 * PX, z1 * PX], out, 970 + n)
    const { half } = side
    side.panel(-half, half, 0, 0.34, 0, BRICK)
    side.panel(-half, half, 0.34, TOP, 0, BLACK)
    side.glass(-half + 0.08, half - 0.08, 0.38, TOP - 0.08, 0.012, Math.max(3, Math.round(half * 4)), 2)
    // Planks of different colours and lengths, in two rows.
    for (const [row, y] of [TOP, TOP + 0.13].entries()) {
      let u = -half - 0.16
      for (let i = 0; u < half + 0.16; i++) {
        const long = 0.3 + ((i * 7 + row * 3 + n) % 4) * 0.13
        const end = Math.min(u + long, half + 0.16)
        side.block(u, end, y, y + 0.12, 0, 0.16, PLANKS[(i * 5 + row * 2 + n) % PLANKS.length])
        u = end + 0.01
      }
    }
    // The door at the front, and the lamps over it.
    if (n === 0) {
      side.panel(-0.3, 0.14, 0, TOP - 0.1, 0.03, BLACK)
      side.glass(-0.26, 0.1, 0.06, TOP - 0.14, 0.04, 1, 2)
      for (const at of [-0.9, -0.5, 0.45]) side.block(at - 0.04, at + 0.04, TOP - 0.16, TOP - 0.06, 0.04, 0.12, LAMP)
    }
  })
  model.slab(outlineOf([WEST - 1, NORTH - 1, EAST + 1, SOUTH + 1]), TOP + 0.02, TOP + 0.27, PAINT.coping)

  // The awning over the seats on the west side.
  const at = (x: number, y: number, z: number) => V(x * PX, y, z * PX)
  const sheet = [at(WEST - 1, 0.98, NORTH + 2), at(WEST - 14, 0.8, NORTH + 2), at(WEST - 14, 0.8, SOUTH), at(WEST - 1, 0.98, SOUTH)]
  model.flat(sheet, UP, METAL)
  model.flat(sheet, V(0, -1, 0), METAL)
  for (const z of [NORTH + 2.6, SOUTH - 0.6]) model.post((WEST - 13.4) * PX, z * PX, 0, 0.8, 0.05, BLACK)

  // The black board by the door.
  model.slab(outlineOf([6, SOUTH + 3, 12, SOUTH + 3.7]), 0.04, 0.98, BLACK)
  return SITE.finish(model, [], new THREE.Color(), id)
}
