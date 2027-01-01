import type * as THREE from 'three'
import { PAINT, Side, gable, same, type Roof } from './facade'

/*
 * The walls that the library and the Pentecost Building have in common: four storeys behind white piers. The lower two
 * lie deep between them, a ledge goes around above those, and a band of windows runs under the eaves.
 */

/** Floors, and the ledge above the second storey. */
export const FLOOR = { second: 1.1, ledge: 2.2, third: 2.36, top: 3.3 }
export const WHITE_EAVES = 4.4
/** The band of windows in the top storey. */
const BAND: [number, number] = [3.52, 4.1]
/** Width of one window with its pier. */
const BAY = 1.32
/** How far the walls are set back behind the piers, from the ground up. */
const DEEP = -0.26
const THIRD = -0.14
const HIGH = -0.08

export type Bays = {
  /** How many windows wide, if not as many as fit. */
  count?: number
  /** Boxes above the third storey, with air conditioners in them. */
  boxes?: boolean
  /** Brick in place of the windows. */
  blind?: boolean
  /** Brick above the band of windows too. */
  brickAbove?: boolean
  /** Height of the eaves. */
  eaves?: number
}

/** The wall between two places on a side. */
export function whiteBays(side: Side, u0: number, u1: number, { count, boxes = false, blind = false, brickAbove = false, eaves = WHITE_EAVES }: Bays = {}) {
  const bays = count ?? Math.max(1, Math.round((u1 - u0) / BAY))
  const width = (u1 - u0) / bays
  const { second, ledge, third, top } = FLOOR
  const band: [number, number] = [BAND[0], eaves - (WHITE_EAVES - BAND[1])]

  side.panel(u0, u1, 0, ledge, DEEP, PAINT.white)
  side.panel(u0, u1, third, top, THIRD, PAINT.white)
  side.panel(u0, u1, top, eaves, HIGH, PAINT.shade)
  side.level(u0, u1, ledge, DEEP, 0, 'below', PAINT.shade)

  // Piers at every bay. The ones at the ends are as wide again, to close the corner.
  for (let i = 0; i <= bays; i++) {
    const u = u0 + i * width
    const pier = (wide: number, y0: number, y1: number, d0: number, d1: number) => {
      const [a, b] = i === 0 ? [u, u + wide] : i === bays ? [u - wide, u] : [u - wide / 2, u + wide / 2]
      side.block(a, b, y0, y1, d0, d1, PAINT.white)
    }
    pier(0.32, 0, ledge, DEEP, 0)
    pier(0.32, third, top, THIRD, 0)
    pier(0.13, top, eaves, HIGH, 0)
  }

  for (let i = 0; i < bays; i++) {
    const u = u0 + (i + 0.5) * width
    // The first and last bay lose more to their pier, so their windows move over.
    const [a, b] = [u - width / 2 + (i === 0 ? 0.32 : 0.16), u + width / 2 - (i === bays - 1 ? 0.32 : 0.16)]
    const middle = (a + b) / 2
    const half = Math.min(0.36, (b - a) / 2 - 0.05)
    const across = half > 0.28 ? 4 : 2
    const on = 0.012

    side.block(a, b, second - 0.02, second + 0.14, DEEP, -0.07, PAINT.white)
    side.block(a, b, 0, 0.1, DEEP, -0.04, PAINT.plinth)
    if (blind) {
      side.panel(a, b, 0.24, 0.92, DEEP + on, PAINT.brick)
      side.panel(a, b, second + 0.24, 1.98, DEEP + on, PAINT.brick)
      side.panel(middle - half, middle + half, third + 0.12, third + 0.2, THIRD + on, PAINT.brick)
      side.panel(middle - half, middle + half, third + 0.26, 3.06, THIRD + on, PAINT.brick)
      side.panel(middle - half, middle + half, 3.12, 3.22, THIRD + on, PAINT.frame)
    } else {
      // Small openings above the windows on the ground.
      for (const s of [-1, 1]) side.panel(...sorted(middle + s * 0.03, middle + s * half), 0.88, 0.98, DEEP + on, PAINT.frame)
      side.glass(middle - half * 0.85, middle + half * 0.85, 0.3, 0.8, DEEP + on, across, 1)
      side.panel(middle - half, middle + half, second + 0.18, second + 0.42, DEEP + on, PAINT.brick)
      side.glass(middle - half, middle + half, second + 0.45, 2.04, DEEP + on, across, 2)
      side.panel(middle - half, middle + half, third + 0.08, third + 0.27, THIRD + on, PAINT.brick)
      side.glass(middle - half, middle + half, third + 0.3, 3.08, THIRD + on, across, 2)
    }
    const [c, d] = [u - width / 2 + 0.065, u + width / 2 - 0.065]
    side.panel(c, d, top, band[0] - 0.02, HIGH + on, PAINT.brick)
    if (blind) {
      side.panel(c + 0.08, d - 0.08, band[0] + 0.05, band[1] - 0.14, HIGH + on, PAINT.brick)
      side.panel(c + 0.08, d - 0.08, band[1] - 0.09, band[1] + 0.04, HIGH + on, PAINT.brick)
    } else {
      side.glass(c, d, ...band, HIGH + on, Math.max(2, Math.round((d - c) / 0.3)), 2)
      if (brickAbove) side.panel(c, d, band[1] + 0.02, band[1] + 0.13, HIGH + on, PAINT.brick)
    }
    if (boxes) {
      side.block(u - width / 2 + 0.1, u + width / 2 - 0.1, 3.12, top + 0.04, THIRD, 0.17, PAINT.white)
      for (const s of [-0.26, 0.18]) side.machine(u + s, top + 0.04, 0.02)
      side.machine(middle - 0.1, third, THIRD)
    } else {
      side.block(a, b, 3.16, top, THIRD, 0, PAINT.white)
    }
  }
  if (!boxes) moulding(side, u0, u1, top - 0.06, top + 0.03, 0.06)
  moulding(side, u0, u1, ledge, third, 0.13)
  moulding(side, u0, u1, ledge - 0.07, ledge, 0.06)
}

const sorted = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a])

/** A strip along the wall that goes on around the corners. */
export function moulding(side: Side, u0: number, u1: number, y0: number, y1: number, reach: number) {
  const past = (u: number, end: -1 | 1) => (same(u, end * side.half) && side.corners[end < 0 ? 0 : 1] ? u + end * reach : u)
  side.block(past(u0, -1), past(u1, 1), y0, y1, THIRD - 0.2, reach, PAINT.white)
}

/** Open corridors on every floor, behind parapets and round columns. */
export function galleries(side: Side, u0: number, u1: number, columns: number, eaves = WHITE_EAVES) {
  const back = -0.95
  const bays = columns + 1
  const width = (u1 - u0) / bays
  side.panel(u0, u1, 0, eaves, back, PAINT.shade)
  side.end(u0, 0, eaves, back, 0, 1, PAINT.shade)
  side.end(u1, 0, eaves, back, 0, -1, PAINT.shade)
  for (const [floor, next] of [[0, FLOOR.second], [FLOOR.second, FLOOR.ledge], [FLOOR.ledge, FLOOR.top], [FLOOR.top, eaves]]) {
    if (floor > 0) {
      side.block(u0, u1, floor - 0.08, floor + 0.08, back, 0, PAINT.white)
      side.block(u0, u1, floor + 0.18, floor + 0.42, -0.08, 0, PAINT.white)
    }
    for (let i = 0; i < bays; i++) {
      const u = u0 + (i + 0.5) * width
      side.panel(u - width * 0.36, u - width * 0.08, floor + 0.08, next - 0.3, back + 0.012, PAINT.door)
      side.glass(u, u + width * 0.38, floor + 0.36, next - 0.3, back + 0.012, 2, 1)
    }
  }
  for (let i = 1; i <= columns; i++) side.column(u0 + i * width, 0, eaves, -0.1, 0.1, PAINT.white)
}

/** The low roof over an entrance, on round columns, with a gable at the front. `reach` is how far it stands out. */
export function canopy(side: Side, u: number, half: number, reach: number, tiles: THREE.Color): Roof {
  const eaves = 1.36
  const back = side.at(0, 0, -1).sub(side.at(0, 0, 0))
  // It leans on the wall.
  const roof: Roof = { edge: [], eaves, slope: 0.42, into: [back.x, back.z] }
  const [d0, d1, over] = [-0.05, reach, 0.24]
  roof.edge = [[-half - over, d0], [half + over, d0], [half + over, d1 + over], [-half - over, d1 + over]].map(([across, d]) => {
    const p = side.at(u + across, 0, d)
    return [p.x, p.z]
  })
  for (const s of [-1, 1]) {
    side.column(u + s * (half - 0.1), 0, eaves - 0.2, reach - 0.12, 0.1, PAINT.white)
    side.block(...sorted(u + s * half, u + s * (half - 0.2)), eaves - 0.24, eaves - 0.02, 0, reach, PAINT.white)
  }
  side.block(u - half, u + half, eaves - 0.24, eaves - 0.02, reach - 0.2, reach, PAINT.white)
  gable(side, u, roof, tiles, { half: half * 0.36, d: reach - 0.2, up: 0.03, overhang: reach + over, pitch: 0.55, color: PAINT.white })
  // Two steps up to the doors, which are dark glass.
  side.block(u - half + 0.1, u + half - 0.1, -0.05, 0.12, -0.1, reach - 0.3, PAINT.paving)
  side.block(u - half - 0.05, u + half + 0.05, -0.05, 0.06, -0.1, reach + 0.05, PAINT.step)
  side.glass(u - half * 0.6, u + half * 0.6, 0.12, 0.98, 0.02, 4, 1)
  return roof
}
