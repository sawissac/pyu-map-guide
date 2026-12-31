import * as THREE from 'three'
import { CHALOEM_PRAKIAT, CHUMPON } from '../data/campus'
import type { MapPoint, Plot } from '../data/types'
import { PAINT, Side, Site, boards, eavesAround, gable, outlineOf, type Roof, type Sign } from './facade'
import { Model, V } from './model'

/*
 * The Chaloem Prakiat (CH) and Chumpon (CP) Buildings: four storeys of brick behind white balconies and tall round
 * columns, with a gable over the middle of the front. After pictures from the road and from above on Google Maps,
 * looked at for reference only. Much is hidden by trees there, so most of it is a guess.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from the centre of each plot,
 * and heights in world units.
 */

const PX = 0.1
const STOREY = 0.95
const STOREYS = 4
const EAVES = STOREY * STOREYS
const OVER = 0.75

const SOFFIT = new THREE.Color('#3d2a26')
const DARK = new THREE.Color('#33231f')

type Block = {
  plot: Plot
  /** The middle of the longest north wall, from the centre of the plot. */
  front: [x: number, z: number]
  name: [thai: string, english: string]
}

const BLOCKS: Block[] = [
  { plot: CHALOEM_PRAKIAT, front: [-3, -14], name: ['เฉลิมพระเกียรติ', 'CHALOEM PRAKIAT  CH'] },
  { plot: CHUMPON, front: [64, -30], name: ['ชุมพล', 'CHUMPON  CP'] },
]

const roofOf = ({ plot }: Block): Roof => ({ edge: eavesAround(outlineOf(plot.walls), OVER), eaves: EAVES, slope: 0.36 })

/** A front: a white balcony along each upper floor, with round columns and brick piers. */
function balconies(side: Side) {
  const { half, model } = side
  const count = Math.max(1, Math.round((half * 2) / 1.3))
  const width = (half * 2) / count
  side.panel(-half, half, 0, EAVES, 0, PAINT.brick)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    for (let floor = 0; floor < STOREYS; floor++) side.glass(u - width * 0.32, u + width * 0.32, floor * STOREY + 0.14, floor * STOREY + 0.72, 0.012, 3)
  }
  for (let i = 0; i <= count; i++) {
    const u = -half + i * width
    side.block(u - 0.1, u + 0.1, 0, EAVES, 0, 0.08, PAINT.brick)
    if (i % 2 === 0) side.column(u, 0, EAVES, 0.48, 0.09, PAINT.white)
  }
  for (let floor = 1; floor < STOREYS; floor++) {
    const y = floor * STOREY
    side.block(-half, half, y - 0.1, y, 0, 0.45, PAINT.white)
    for (let i = 0; i < count; i++) {
      const u = -half + (i + 0.5) * width
      side.block(u - width * 0.42, u + width * 0.42, y, y + 0.3, 0.39, 0.46, PAINT.white)
    }
    model.beam(side.at(-half, y + 0.33, 0.42), side.at(half, y + 0.33, 0.42), 0.05, 0.04, PAINT.door)
  }
}

/** The other sides: white bands at the floors and windows in white frames. */
function windows(side: Side) {
  const { half } = side
  const count = Math.max(1, Math.round((half * 2) / 1.3))
  const width = (half * 2) / count
  side.panel(-half, half, 0, EAVES, 0, PAINT.brick)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    for (let floor = 0; floor < STOREYS; floor++) {
      const y = floor * STOREY
      side.block(u - width * 0.34, u + width * 0.34, y + 0.22, y + 0.72, -0.02, 0.03, PAINT.white)
      side.glass(u - width * 0.29, u + width * 0.29, y + 0.3, y + 0.67, 0.035, 3)
    }
  }
  for (let i = 0; i <= count; i++) {
    const u = -half + i * width
    side.block(u - 0.09, u + 0.09, 0, EAVES, 0, 0.09, PAINT.brick)
  }
  for (let floor = 1; floor <= STOREYS; floor++) side.block(-half, half, floor * STOREY - 0.11, floor * STOREY, 0, 0.12, PAINT.white)
}

function create(block: Block, tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const { plot, front } = block
  const site = new Site(plot)
  const roof = roofOf(block)
  const model = new Model(id)
  model.face(plot.turn)
  for (let i = 0; i < site.corners.length; i++) {
    const side = site.side(model, i, 941 + i)
    const out = side.at(0, 0, 1).sub(side.at(0, 0, 0))
    if (out.z < -0.5) balconies(side)
    else windows(side)
  }
  const [x, z] = [front[0] * PX, front[1] * PX]
  const middle = new Side(model, [x + 2, z], [x - 2, z], [0, -1], 960)
  gable(middle, 0, roof, tiles, { half: 1.8, d: 0.3, up: 0.12, overhang: OVER, pitch: 0.42 })
  // The doorway, and the white board that the name stands on.
  middle.panel(-0.7, 0.7, 0, 0.75, 0.03, DARK)
  model.slab(outlineOf([front[0] - 14, front[1] - 5.2, front[0] + 14, front[1] - 4]), STOREY - 0.1, STOREY + 0.36, PAINT.white)
  boards(model, roof, SOFFIT, 0.08)
  model.beam(V(x - 2, EAVES - 0.05, z - 0.5), V(x + 2, EAVES - 0.05, z - 0.5), 0.08, 0.1, PAINT.white)
  return site.finish(model, [roof], tiles, id)
}

function signOf({ plot, front, name }: Block): Sign {
  const site = new Site(plot)
  return {
    at: site.point(front[0] * PX, STOREY + 0.13, (front[1] - 5.4) * PX),
    wide: 2.6,
    high: 0.44,
    turn: site.facing(0, -1),
    ink: '#2b2d31',
    lines: [
      { text: name[0], size: 0.44, y: 0.3 },
      { text: name[1], size: 0.3, y: 0.76 },
    ],
  }
}

/** One model for each, by footprint. */
export const BALCONY_MODELS = BLOCKS.map((block) => {
  const site = new Site(block.plot)
  return {
    footprint: block.plot.footprint,
    create: (tiles: THREE.Color, id: number) => create(block, tiles, id),
    top: (at: MapPoint) => site.top([roofOf(block)], at),
  }
})

export const BALCONY_SIGNS: Sign[] = BLOCKS.map(signOf)
