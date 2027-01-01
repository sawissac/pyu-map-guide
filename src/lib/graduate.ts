import * as THREE from 'three'
import { GRADUATE } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, gable, outlineOf, same, type Roof, type Sign } from './facade'
import { Model } from './model'
import { FLOOR, WHITE_EAVES, canopy, galleries, moulding, whiteBays } from './whiteWalls'

/*
 * Graduate and International Studies, the Pentecost Building. The east and south sides are after a photograph by
 * Ryomaandres on Wikimedia Commons, "Payap University 56.jpg", CC BY-SA 4.0, taken from the roundabout. The other
 * sides are a guess: the same walls all the way around.
 *
 * x runs to the east and z to the south, but for a slight turn. In world units, measured from `GRADUATE.centre`.
 */

/** The bay in the middle of the east side, which stands out and has a roof of its own. */
const BAY = { front: 6.9, north: -1.9, south: 2, eaves: 4.56 }
const MIDDLE = (BAY.north + BAY.south) / 2
const OVERHANG = 0.55
/** The south side, and how much of it has open corridors, from the west. */
const SOUTH = 8.8
const OPEN_TO = 2.6

const MAIN_ROOF: Roof = {
  edge: eavesAround(outlineOf([-62, -94, -19, -70, 55, 88, -19, 110, -62, 40, -111, -40]), OVERHANG),
  eaves: WHITE_EAVES,
  slope: 0.34,
}
const BAY_ROOF: Roof = {
  edge: eavesAround(outlineOf([10, BAY.north * 10, BAY.front * 10, BAY.south * 10]), OVERHANG),
  eaves: BAY.eaves,
  slope: 0.34,
  into: [-1, 0],
}

const SITE = new Site(GRADUATE)
export const graduateTop = (at: MapPoint) => SITE.top([MAIN_ROOF, BAY_ROOF], at)

// Both names hang above 2.15: the gable of the canopy meets the wall just below that, and would cover them.
export const GRADUATE_SIGNS: Sign[] = [
  {
    at: SITE.point(BAY.front + 0.02, 2.7, MIDDLE),
    wide: 1.8,
    high: 0.36,
    turn: SITE.facing(1, 0),
    ink: '#33363a',
    lines: [
      { text: 'เพ็นเทคอสต์', size: 0.5, y: 0.34 },
      { text: 'PENTECOST', size: 0.3, y: 0.8 },
    ],
  },
  {
    at: SITE.point(BAY.front + 0.02, 2.34, MIDDLE),
    wide: 1.8,
    high: 0.32,
    turn: SITE.facing(1, 0),
    ink: '#33363a',
    lines: [
      { text: 'วิทยาลัยนานาชาติ', size: 0.46, y: 0.32 },
      { text: 'INTERNATIONAL COLLEGE', size: 0.28, y: 0.79 },
    ],
  },
]

/** The bay in the middle of the east side: a blank white wall with the names on it, and slits of glass in brick on top. */
function middleBay(model: Model) {
  const side = new Side(model, [BAY.front, BAY.north], [BAY.front, BAY.south], [1, 0], 101)
  const { half } = side
  const { ledge, top } = FLOOR
  side.panel(-half, half, 0, 3.02, 0, PAINT.white)
  // A shallow panel around the names.
  side.panel(-half, half, ledge, 3.02, -0.03, PAINT.white)
  side.panel(-half + 0.5, half - 0.5, ledge + 0.12, 2.94, 0.005, PAINT.shade)
  side.panel(-half + 0.56, half - 0.56, ledge + 0.12, 2.88, 0.009, PAINT.white)
  side.block(-half - 0.05, half + 0.05, 3.02, 3.14, -0.1, 0.06, PAINT.white)
  side.panel(-half, half, 3.14, BAY.eaves, -0.08, PAINT.brick)
  for (const s of [-1, 1]) {
    const [u0, u1] = [s * half, s * (half - 0.34)].sort((a, b) => a - b)
    side.block(u0, u1, 3.14, BAY.eaves, -0.1, 0, PAINT.white)
    // Slits below the names, down to the canopy.
    side.panel(...([s * 1.28, s * 1.5].sort((a, b) => a - b) as [number, number]), 1.7, 2.12, 0.012, PAINT.coping)
  }
  for (let i = 0; i < 4; i++) {
    const u = -1.05 + i * 0.7
    side.glass(u - 0.15, u + 0.15, 3.24, 4.16, -0.068, 1, 3)
  }
  side.panel(-half + 0.34, half - 0.34, 4.24, BAY.eaves, -0.07, PAINT.shade)

  for (const [z, way] of [[BAY.north, -1], [BAY.south, 1]]) {
    const flank = new Side(model, [5, z], [BAY.front, z], [0, way], 102)
    flank.panel(-flank.half, flank.half, 0, BAY.eaves, 0, PAINT.white)
    flank.panel(-flank.half, flank.half - 0.3, top - 0.16, BAY.eaves, 0.012, PAINT.brick)
  }
}

/** The whole building. `id` is what the shader highlights it by. */
export function createGraduate(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(GRADUATE.turn)
  const roofs = [MAIN_ROOF, BAY_ROOF]
  SITE.corners.forEach(([x, z], i) => {
    const [nx, nz] = SITE.corners[(i + 1) % SITE.corners.length]
    // The bay in the middle of the east side is built by itself.
    if (Math.max(x, nx) > 6) return
    const side = SITE.side(model, i, 110 + i)
    const east = same(x, nx) && x > 5
    if (!same(z, nz) || !same(z, SOUTH) || x < 0) return whiteBays(side, -side.half, side.half, { boxes: east })
    // The south side: solid at the corner, then open corridors up to the wing.
    const open = side.near([OPEN_TO, SOUTH])
    whiteBays(side, -side.half, open, { count: 2 })
    galleries(side, open, side.half, 2)
    moulding(side, open, side.half, FLOOR.ledge - 0.04, FLOOR.third - 0.04, 0.02)
    // Far enough from the corner to stay clear of the hip.
    gable(side, side.near([3.1, SOUTH]), MAIN_ROOF, tiles, { half: 0.75, d: -0.1, up: 0.05, overhang: OVERHANG })
    gable(side, side.near([-0.6, SOUTH]), MAIN_ROOF, tiles, { half: 0.55, d: -0.1, up: 0.05, overhang: OVERHANG })
    roofs.push(canopy(side, side.near([-0.7, SOUTH]), 1.05, 1, tiles))
  })
  middleBay(model)
  const front = new Side(model, [BAY.front, BAY.north], [BAY.front, BAY.south], [1, 0], 103)
  gable(front, 0, BAY_ROOF, tiles, { half: 0.85, d: -0.15, up: 0.05, overhang: OVERHANG, pitch: 0.6 })
  roofs.push(canopy(front, 0, 1.35, 1.1, tiles))
  for (const roof of roofs) boards(model, roof)
  return SITE.finish(model, roofs, tiles, id)
}
