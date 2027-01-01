import * as THREE from 'three'
import { BENJABAN, PANTASANYA, TRINITY } from '../data/campus'
import type { MapPoint, Plot } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, outlineOf, type Roof, type Sign } from './facade'
import { Model, V } from './model'

/*
 * The Pantasanya (PT), Benjaban (BB) and Trinity (TR) Buildings, which are built alike and only lettered differently.
 * What they are made of and how they look is after pictures of the Trinity Building from the road and from across its
 * stream, and of all three roofs from above on Google Maps, which were looked at for reference only.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from the centre of each plot,
 * and heights in world units.
 */

const PX = 0.1
const STOREY = 1
const EAVES = 3.05
/** The eaves stand far out. */
const OVER = 1

const DARK = new THREE.Color('#33231f')
const SOFFIT = new THREE.Color('#3d2a26')
const BANNER = new THREE.Color('#1f2f6b')

type Hall = {
  plot: Plot
  /** Where the stair tower stands: the east wall it is on, and the middle of it along that wall. */
  face: number
  middle: number
  /** What the upper balcony says, what the lower one says, and the letters on the banner. */
  name: [thai: string, english: string]
  faculty: [thai: string, first: string, second: string]
  banner: string
}

const HALLS: Hall[] = [
  { plot: PANTASANYA, face: 109, middle: 3, name: ['พันธสัญญา', 'PANTASANYA'], faculty: ['คณะสังคมศาสตร์', 'FACULTY OF', 'SOCIAL SCIENCES'], banner: 'PT' },
  { plot: BENJABAN, face: 66, middle: 3, name: ['เบญจบรรณ', 'BENJABAN'], faculty: ['คณะมนุษยศาสตร์', 'FACULTY OF', 'HUMANITIES'], banner: 'BB' },
  { plot: TRINITY, face: 84, middle: 3, name: ['ทรินิตี้', 'TRINITY'], faculty: ['คณะบริหารธุรกิจ', 'FACULTY OF BUSINESS', 'ADMINISTRATION'], banner: 'BA' },
]

/** The big roof over the walls, and a smaller one that reaches out over the stair tower. */
const roofsOf = ({ plot, face, middle }: Hall): Roof[] => [
  { edge: eavesAround(outlineOf(plot.walls), OVER), eaves: EAVES, slope: 0.36 },
  { edge: eavesAround(outlineOf([face - 16, middle - 13, face + 9, middle + 15]), 0.35), eaves: EAVES, slope: 0.36, into: [-1, 0] },
]

/** The side toward the courtyard: a gallery on each upper floor, with round columns and brick piers. */
function gallery(side: Side) {
  const { half, model } = side
  const count = Math.max(1, Math.round((half * 2) / 1.6))
  const width = (half * 2) / count
  side.panel(-half, half, 0, EAVES, 0, DARK)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    for (let floor = 0; floor < 3; floor++) side.glass(u - width * 0.3, u + width * 0.3, floor * STOREY + 0.18, floor * STOREY + 0.76, 0.012, 4)
  }
  for (let i = 0; i <= count; i++) {
    const u = -half + i * width
    side.block(u - 0.13, u + 0.13, 0, EAVES, 0, 0.09, PAINT.brick)
    side.column(u, 0, EAVES, 0.34, 0.08, PAINT.white)
  }
  for (const floor of [1, 2]) {
    const y = floor * STOREY
    side.block(-half, half, y - 0.12, y, 0, 0.4, PAINT.white)
    side.block(-half, half, y, y + 0.34, 0.34, 0.4, PAINT.white)
    model.beam(side.at(-half, y + 0.36, 0.37), side.at(half, y + 0.36, 0.37), 0.06, 0.04, PAINT.door)
  }
}

/** The other sides: brick piers, white windows between them, and white bands at the floors. */
function windows(side: Side, canopy: boolean) {
  const { half } = side
  const count = Math.max(1, Math.round((half * 2) / 1.5))
  const width = (half * 2) / count
  const span = width * 0.32
  side.panel(-half, half, 0, EAVES, 0, PAINT.brick)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    for (const floor of [1, 2]) {
      const y = floor * STOREY
      side.block(u - span - 0.05, u + span + 0.05, y + 0.14, y + 0.7, -0.02, 0.03, PAINT.white)
      side.glass(u - span, u + span, y + 0.28, y + 0.66, 0.035, 4)
      if ((i + floor) % 3 === 0) side.machine(u, y + 0.72, 0)
    }
    if (i % 2 === 0) side.glass(u - span, u + span, 0.24, 0.66, 0.012, 3)
    else {
      side.panel(u - span, u + span, 0, 0.8, 0.012, PAINT.white)
      side.glass(u - 0.12, u + 0.12, 0.3, 0.62, 0.02, 2)
    }
  }
  for (let i = 0; i <= count; i++) {
    const u = -half + i * width
    side.block(u - 0.11, u + 0.11, 0, EAVES, 0, 0.1, PAINT.brick)
  }
  for (const floor of [1, 2]) side.block(-half, half, floor * STOREY - 0.14, floor * STOREY + 0.08, 0, 0.13, PAINT.white)
  side.block(-half, half, EAVES - 0.14, EAVES, 0, 0.12, PAINT.white)
  if (canopy) side.block(-half, half, STOREY - 0.08, STOREY + 0.02, 0, 0.45, PAINT.white)
}

/** The stair tower at the east end: two lettered balconies, tall columns, the stairs and a banner. */
function tower(model: Model, { face, middle }: Hall) {
  const spot = (x: number, y: number, z: number) => V(x * PX, y, z * PX)
  const slab = (box: number[], y0: number, y1: number, color: THREE.Color) => model.slab(outlineOf(box), y0, y1, color)
  const [north, south, out] = [middle - 11, middle + 11, face + 12]

  for (const z of [north - 1, south + 1]) model.column((face + 9) * PX, z * PX, 0, EAVES, 0.13, PAINT.white)
  for (const floor of [1, 2]) {
    const y = floor * STOREY
    slab([face, north, out, south], y - 0.14, y, PAINT.white)
    for (const box of [
      [out - 0.9, north, out, south],
      [face, north, out, north + 0.9],
      [face, south - 0.9, out, south],
    ]) {
      slab(box, y, y + 0.48, PAINT.white)
      slab(box, y + 0.48, y + 0.53, PAINT.door)
    }
  }
  // The doorway under the balconies, and a brick pier up beside it.
  slab([face, middle - 5, face + 0.4, middle + 4], 0, 0.82, DARK)
  slab([face, north - 4, face + 3, north], 0, EAVES, PAINT.brick)

  // Two flights of stairs, up to each balcony from the south.
  for (const [x, from, to, low] of [
    [face + 8, south + 17, south, 0],
    [face + 3, south + 12, south, STOREY],
  ]) {
    const flight = (lift: number, dx: number, wide: number, high: number, color: THREE.Color) =>
      model.beam(spot(x + dx, low + lift, from), spot(x + dx, low + STOREY + lift - 0.07, to), wide, high, color, V(1, 0, 0))
    flight(0.04, 0, 0.5, 0.14, PAINT.shade)
    for (const s of [-1, 1]) flight(0.24, s * 2.6, 0.07, 0.3, PAINT.white)
  }
  // The landing that the upper flight starts from.
  slab([face, south + 10, face + 6, south + 16], STOREY - 0.14, STOREY, PAINT.white)
  model.post((face + 5) * PX, (south + 15) * PX, 0, STOREY - 0.14, 0.12, PAINT.white)

  // The banner, hung from the upper balcony.
  slab([out - 0.4, south + 1.5, out + 0.2, south + 7], STOREY + 0.55, 2 * STOREY + 0.45, BANNER)
}

/** What is written on one of them. */
function signsOf({ plot, face, middle, name, faculty, banner }: Hall): Sign[] {
  const site = new Site(plot)
  const turn = site.facing(1, 0)
  const at = (x: number, y: number, z: number) => site.point(x * PX, y, z * PX)
  const out = face + 12.25
  return [
    {
      at: at(out, 2 * STOREY + 0.17, middle),
      wide: 2,
      high: 0.56,
      turn,
      ink: '#2b2d31',
      lines: [
        { text: name[0], size: 0.46, y: 0.3 },
        { text: name[1], size: 0.38, y: 0.76 },
      ],
    },
    {
      at: at(out, STOREY + 0.17, middle),
      wide: 2,
      high: 0.58,
      turn,
      ink: '#2b2d31',
      lines: [
        { text: faculty[0], size: 0.32, y: 0.2 },
        { text: faculty[1], size: 0.26, y: 0.53 },
        { text: faculty[2], size: 0.26, y: 0.82 },
      ],
    },
    {
      at: at(out + 0.2, STOREY + 1, middle + 15.25),
      wide: 0.5,
      high: 0.8,
      turn,
      ink: '#e4c15a',
      glow: 0.25,
      lines: [
        { text: banner, size: 0.34, y: 0.3 },
        { text: 'PAYAP', size: 0.15, y: 0.66 },
        { text: 'UNIVERSITY', size: 0.09, y: 0.82 },
      ],
    },
  ]
}

function create(hall: Hall, tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const site = new Site(hall.plot)
  const roofs = roofsOf(hall)
  const model = new Model(id)
  model.face(hall.plot.turn)
  for (let i = 0; i < site.corners.length; i++) {
    const side = site.side(model, i, 801 + i)
    const out = side.at(0, 0, 1).sub(side.at(0, 0, 0))
    if (out.z < -0.5) gallery(side)
    else windows(side, out.z > 0.5)
  }
  tower(model, hall)
  for (const roof of roofs) boards(model, roof, SOFFIT, 0.08)
  return site.finish(model, roofs, tiles, id)
}

/** One model for each, by footprint. */
export const HALL_MODELS = HALLS.map((hall) => {
  const site = new Site(hall.plot)
  return {
    footprint: hall.plot.footprint,
    create: (tiles: THREE.Color, id: number) => create(hall, tiles, id),
    top: (at: MapPoint) => site.top(roofsOf(hall), at),
  }
})

export const HALL_SIGNS: Sign[] = HALLS.flatMap(signsOf)
