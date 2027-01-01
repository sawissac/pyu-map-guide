import * as THREE from 'three'
import { LIBRARY, LIBRARY_EAST } from '../data/campus'
import type { MapPoint } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, gable, outlineOf, same, type Roof, type Sign } from './facade'
import { Model } from './model'
import { WHITE_EAVES, moulding, whiteBays } from './whiteWalls'

/*
 * The library, the Sirindhorn Learning Resource Center. The entrance and the walls beside it are after a photograph by
 * Ryomaandres on Wikimedia Commons, "Payap University 55.jpg", CC BY-SA 4.0. The other sides are a guess: the same
 * walls all the way around.
 *
 * x runs along the front, to the east, and z to the front. In world units, measured from `LIBRARY.centre`.
 */

/** The block in the middle of the front, which is taller, and the entrance that stands out from it. */
const BLOCK = { west: -5.6, east: 0, front: 7.2, back: 1.6, eaves: 5.05 }
const PORTAL = { middle: -2.8, half: 1.1, front: 8.4, lintel: 1.42, beam: 2.72, floor: 3.06, eaves: 4.24 }
const OVERHANG = 0.55
const SLOPE = 0.4

const box = (x0: number, z0: number, x1: number, z1: number) => outlineOf([x0 * 10, z0 * 10, x1 * 10, z1 * 10])

const MAIN_ROOF: Roof = {
  edge: eavesAround(outlineOf([-25, -82, 57, -10, 94, 72, 34, 58, -92, 72, -150, 52, -210, -4, -150, -34]), 0.5),
  eaves: WHITE_EAVES,
  slope: SLOPE,
}
const BLOCK_ROOF: Roof = { edge: eavesAround(box(BLOCK.west, BLOCK.back, BLOCK.east, BLOCK.front), OVERHANG), eaves: BLOCK.eaves, slope: SLOPE, into: [0, -1] }
const PORTAL_ROOF: Roof = {
  edge: eavesAround(box(PORTAL.middle - PORTAL.half, 4.5, PORTAL.middle + PORTAL.half, PORTAL.front), 0.5),
  eaves: PORTAL.eaves,
  slope: SLOPE,
}
const ROOFS = [MAIN_ROOF, BLOCK_ROOF, PORTAL_ROOF]
const EAST_ROOFS: Roof[] = [{ edge: eavesAround(outlineOf(LIBRARY_EAST.walls), 0.5), eaves: WHITE_EAVES, slope: SLOPE }]

const SITE = new Site(LIBRARY)
const EAST_SITE = new Site(LIBRARY_EAST)

export const libraryTop = (at: MapPoint) => SITE.top(ROOFS, at)
export const libraryEastTop = (at: MapPoint) => EAST_SITE.top(EAST_ROOFS, at)

export const LIBRARY_SIGNS: Sign[] = [
  {
    at: SITE.point(PORTAL.middle, 2.07, PORTAL.front - 0.13),
    wide: 1.3,
    high: 1,
    turn: SITE.facing(0, 1),
    ink: '#e9d9a4',
    lines: [
      { text: 'ศูนย์ทรัพยากร', size: 0.165, y: 0.22 },
      { text: 'การเรียนรู้สิรินธร', size: 0.165, y: 0.45 },
      { text: 'SIRINDHORN LEARNING', size: 0.105, y: 0.68 },
      { text: 'RESOURCE CENTER', size: 0.105, y: 0.83 },
    ],
  },
]

/** The entrance: tall white piers, a black sign over the way in, and a storey with a roof of its own on top. */
function portal(model: Model, tiles: THREE.Color) {
  const { middle, half, front, lintel, beam, floor, eaves } = PORTAL
  const deep = front - BLOCK.front
  const side = new Side(model, [middle + half, front], [middle - half, front], [0, 1], 61)
  const pier = 0.34
  for (const s of [-1, 1]) {
    const range = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b])
    side.block(...range(half - pier, half), 0, beam, -deep, 0, PAINT.white)
    // A thinner pier beside it, set back a little.
    side.block(...range(half - pier - 0.1, half - pier), 0, beam, -deep, -0.1, PAINT.white)
    side.block(...range(half - pier - 0.02, half + 0.04), 0, 0.12, -deep, 0.04, PAINT.plinth)
    // A window in each half of the storey on top, between flat pillars.
    side.panel(...range(0.1, half - 0.24), floor + 0.16, eaves, -0.02, PAINT.shade)
    side.glass(...range(0.16, half - 0.3), floor + 0.24, eaves - 0.42, 0, 4, 2)
    side.panel(...range(0.16, half - 0.3), eaves - 0.38, eaves - 0.28, 0, PAINT.brick)
    side.block(...range(half - 0.24, half), floor, eaves, -0.1, 0.05, PAINT.white)
    // The flanks above the beam.
    const flank = new Side(model, [middle + s * half, BLOCK.front - 0.4], [middle + s * half, front], [s, 0], 62)
    flank.panel(-flank.half, flank.half, floor, eaves, 0, PAINT.white)
    flank.block(-flank.half, flank.half, beam, floor, -0.1, 0.05, PAINT.white)
  }
  side.block(-0.1, 0.1, floor, eaves, -0.1, 0.03, PAINT.white)
  side.panel(-half, half, floor, eaves, -0.03, PAINT.white)
  side.block(-half - 0.05, half + 0.05, beam, floor, -deep, 0.05, PAINT.white)
  side.block(-half - 0.12, half + 0.12, floor - 0.08, floor + 0.02, -deep, 0.12, PAINT.white)
  // The sign, on slabs of black stone.
  const inner = half - pier - 0.1
  side.block(-inner, inner, lintel, beam, -0.4, -0.15, PAINT.sign)
  side.block(-inner, inner, lintel - 0.12, lintel, -0.4, -0.1, PAINT.white)
  // The hall behind it, open in front.
  const back = -deep - 1.4
  side.panel(-inner, inner, 0, lintel, back, PAINT.coping)
  side.glass(-inner + 0.05, inner - 0.05, 0.3, 1.2, back + 0.02, 5, 2)
  side.level(-inner, inner, lintel - 0.12, back, -0.1, 'below', PAINT.shade)
  for (const s of [-1, 1]) {
    side.end(s * inner, 0, lintel, back, -deep, -s, PAINT.shade)
    side.block(s * 0.32 - 0.06, s * 0.32 + 0.06, 0.2, lintel - 0.12, -deep - 0.5, -deep - 0.38, PAINT.white)
  }
  side.level(-inner, inner, 0.28, back, 0, 'above', PAINT.paving)
  for (let k = 0; k < 4; k++) side.block(-half + 0.2, half - 0.2, -0.05, 0.28 - k * 0.07, -0.3, k * 0.13 + 0.05, k % 2 ? PAINT.step : PAINT.paving)
  // Raised beds on both sides of the steps.
  for (const s of [-1, 1]) {
    const [u0, u1] = [s * (half + 0.12), s * (half + 1.6)].sort((a, b) => a - b)
    side.block(u0, u1, 0, 0.22, -deep + 0.02, -0.1, PAINT.plinth)
  }
  gable(side, 0, PORTAL_ROOF, tiles, { half: 0.6, d: -0.12, up: 0.02, overhang: 0.5, pitch: 0.5 })
}

/** The library proper. `id` is what the shader highlights it by. */
export function createLibrary(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(LIBRARY.turn)
  SITE.corners.forEach(([x, z], i) => {
    const side = SITE.side(model, i, 40 + i)
    const [nx, nz] = SITE.corners[(i + 1) % SITE.corners.length]
    const inBlock = (px: number, pz: number) => px >= BLOCK.west - 0.01 && px <= BLOCK.east + 0.01 && pz > 5.7
    // The entrance is built by itself.
    if (Math.max(z, nz) > BLOCK.front + 0.1) return
    if (!inBlock(x, z) || !inBlock(nx, nz)) return whiteBays(side, -side.half, side.half, { brickAbove: true })
    // Two bays on both sides of the entrance. East of it they are bricked up.
    const front = same(z, nz)
    whiteBays(side, -side.half, side.half, { count: front ? 2 : 1, blind: front && x > PORTAL.middle, brickAbove: true, eaves: BLOCK.eaves })
  })
  // The flanks of the tall block, where they rise above the main roof.
  for (const [x, way] of [[BLOCK.west, -1], [BLOCK.east, 1]]) {
    const flank = new Side(model, [x, BLOCK.back], [x, 5.8], [way, 0], 63)
    flank.panel(-flank.half, flank.half, WHITE_EAVES, BLOCK.eaves, 0, PAINT.shade)
  }
  const face = new Side(model, [BLOCK.east, BLOCK.front], [BLOCK.west, BLOCK.front], [0, 1], 64)
  face.panel(-PORTAL.half, PORTAL.half, PORTAL.beam, BLOCK.eaves, -0.08, PAINT.white)
  moulding(face, -PORTAL.half, PORTAL.half, 3.24, 3.33, 0.06)
  portal(model, tiles)
  for (const roof of ROOFS) boards(model, roof)
  return SITE.finish(model, ROOFS, tiles, id)
}

/** The part across the lane. No photograph shows it, so it has the walls of the rest. */
export function createLibraryEast(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(LIBRARY_EAST.turn)
  EAST_SITE.corners.forEach((_, i) => {
    const side = EAST_SITE.side(model, i, 80 + i)
    whiteBays(side, -side.half, side.half, { brickAbove: true })
  })
  const [door] = LIBRARY_EAST.doors
  const west = new Side(model, [door.at[0] / 10, door.at[1] / 10 - 1], [door.at[0] / 10, door.at[1] / 10 + 1], [-1, 0], 90)
  west.block(-0.5, 0.5, 0, 0.98, -0.3, 0.05, PAINT.white)
  west.glass(-0.4, 0.4, 0.08, 0.9, 0.06, 4)
  west.block(-0.7, 0.7, 0.98, 1.06, -0.3, 0.42, PAINT.boards)
  west.block(-0.6, 0.6, -0.05, 0.08, -0.3, 0.3, PAINT.step)
  boards(model, EAST_ROOFS[0])
  return EAST_SITE.finish(model, EAST_ROOFS, tiles, id)
}
