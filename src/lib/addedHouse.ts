import * as THREE from 'three'
import { LANDMARKS, type Landmark } from '../data/campus'
import type { AddedPlot } from './addedPlots'
import { PAINT, Side, Site, boards, eavesAround, type Point, type Roof, type Sign } from './facade'
import { Model, UP } from './model'
import { EAVES, SURFACE } from './roofGeometry'
import { SCALE } from './space'

/*
 * The small building of a landmark that was added in the dashboard: white walls on a stone base, windows in frames, and
 * a double door under a porch with a gable of its own. The front looks along +z until the plot turns it to the road.
 * In world units.
 */

const BASE = 0.2
const FLOOR = 1.2
const SLOPE = 0.52
/** From the middle of one window to the next. */
const BAY = 1.55

/** The porch: how far its columns and its roof stand out, the height of its beam, and the pitch of its gable. */
const COLUMNS = 0.92
const PORCH = 1.1
const BEAM: [number, number] = [1.24, 1.37]
const PITCH = 0.6

const DOOR = new THREE.Color('#8a4f2c')
const PANEL = new THREE.Color('#6d3c20')
const BRASS = new THREE.Color('#d9a94a')
const LANTERN = new THREE.Color('#ffdc9a')

const ROOF_OF = new WeakMap<AddedPlot, { site: Site; roof: Roof }>()

function layOut(plot: AddedPlot) {
  const known = ROOF_OF.get(plot)
  if (known) return known
  const { centre, half, out, height } = plot
  const site = new Site({ footprint: '', centre, turn: THREE.MathUtils.radToDeg(Math.atan2(-out[0], out[1])), walls: [-half[0], -half[1], half[0], half[1]], doors: [] })
  const made = { site, roof: { edge: eavesAround(site.corners, EAVES), eaves: height * SCALE, slope: SLOPE } }
  ROOF_OF.set(plot, made)
  return made
}

/** Height of its roof over the middle. */
export function addedTop(plot: AddedPlot): number {
  const { site, roof } = layOut(plot)
  return site.top([roof], plot.centre)
}

const isHut = ({ half }: AddedPlot) => half[0] < 20
/** Half the width of the porch. */
const porchOf = (plot: AddedPlot) => (isHut(plot) ? 0.66 : 0.92)

/** A window of two panes in a white frame, with a sill. */
function pane(side: Side, u: number, wide: number, y0: number, y1: number) {
  const half = wide / 2
  side.block(u - half - 0.06, u + half + 0.06, y0 - 0.05, y1 + 0.06, 0, 0.05, PAINT.white)
  side.block(u - half - 0.11, u + half + 0.11, y0 - 0.1, y0 - 0.04, 0, 0.11, PAINT.plinth)
  side.glass(u - half, u + half, y0, y1, 0.055, 2, 2)
}

/** A wall with its base, a band at every floor and pillars at the corners. */
function wall(side: Side, eaves: number, floors: number) {
  const { half } = side
  side.panel(-half, half, 0, eaves, 0, PAINT.white)
  side.block(-half - 0.07, half + 0.07, 0, BASE, 0, 0.07, PAINT.plinth)
  for (let floor = 1; floor < floors; floor++) side.block(-half, half, BASE + floor * FLOOR - 0.06, BASE + floor * FLOOR + 0.03, 0, 0.05, PAINT.shade)
  for (const s of [-1, 1]) side.block(s * half - 0.09, s * half + 0.09, BASE, eaves, 0, 0.055, PAINT.dormer)
}

/** Two leaves with panels, glass above them, and a lantern on either side. */
function door(side: Side) {
  const [half, top] = [0.38, 1.02]
  side.block(-half - 0.08, half + 0.08, 0.1, top + 0.2, 0, 0.06, PAINT.dormer)
  side.glass(-half, half, top + 0.02, top + 0.15, 0.065, 4)
  for (const s of [-1, 1]) {
    const [u0, u1] = [Math.min(0, s * half), Math.max(0, s * half)]
    side.panel(u0 + 0.008, u1 - 0.008, 0.12, top, 0.07, DOOR)
    side.panel(u0 + 0.07, u1 - 0.07, 0.2, 0.48, 0.076, PANEL)
    side.panel(u0 + 0.07, u1 - 0.07, 0.55, top - 0.07, 0.076, PANEL)
    side.block(s * 0.055 - 0.014, s * 0.055 + 0.014, 0.46, 0.62, 0.07, 0.1, BRASS)
    const u = s * (half + 0.17)
    side.block(u - 0.045, u + 0.045, 0.8, 0.98, 0, 0.1, PAINT.frame)
    side.model.flat([side.at(u - 0.03, 0.82, 0.106), side.at(u + 0.03, 0.82, 0.106), side.at(u + 0.03, 0.96, 0.106), side.at(u - 0.03, 0.96, 0.106)], side.at(0, 0, 1).sub(side.at(0, 0, 0)), LANTERN, [SURFACE.glass, 0, 0])
  }
}

/** Steps, two columns, and a tiled gable that runs back under the eaves of the house. */
function porch(side: Side, half: number, roof: Roof, tiles: THREE.Color) {
  const { model } = side
  side.block(-half, half, 0, 0.1, 0, PORCH, PAINT.plinth)
  side.block(-half * 0.72, half * 0.72, 0, 0.05, PORCH, PORCH + 0.2, PAINT.step)
  for (const s of [-1, 1]) {
    const u = s * (half - 0.14)
    side.block(u - 0.1, u + 0.1, 0.1, 0.17, COLUMNS - 0.1, COLUMNS + 0.1, PAINT.shade)
    side.column(u, 0.17, BEAM[0], COLUMNS, 0.062, PAINT.white)
    side.block(u - 0.09, u + 0.09, BEAM[0] - 0.06, BEAM[0], COLUMNS - 0.09, COLUMNS + 0.09, PAINT.white)
    side.block(u - 0.06, u + 0.06, BEAM[0], BEAM[1], 0, COLUMNS, PAINT.white)
  }
  side.block(-half + 0.08, half - 0.08, BEAM[0], BEAM[1], COLUMNS - 0.07, COLUMNS + 0.07, PAINT.white)
  side.level(-half + 0.1, half - 0.1, BEAM[0] + 0.05, 0, COLUMNS, 'below', PAINT.boards)

  const tip = BEAM[1] + half * PITCH
  const [out, along] = [side.at(0, 0, 1).sub(side.at(0, 0, 0)), side.at(1, 0, 0).sub(side.at(0, 0, 0))]
  model.flat([side.at(-half, BEAM[1], COLUMNS + 0.05), side.at(half, BEAM[1], COLUMNS + 0.05), side.at(0, tip, COLUMNS + 0.05)], out, PAINT.dormer)
  // It ends at the wall, or where it runs into the roof of the house.
  const meets = (y: number) => (y > roof.eaves ? EAVES - (y - roof.eaves) / SLOPE - 0.1 : 0)
  const [edge, low, rise] = [half + 0.13, BEAM[1] - 0.13 * PITCH, 0.07]
  for (const s of [-1, 1]) {
    const slant = along.clone().multiplyScalar(s * PITCH)
    model.flat([side.at(0, tip + rise, PORCH), side.at(s * edge, low + rise, PORCH), side.at(s * edge, low + rise, 0), side.at(0, tip + rise, meets(tip + rise))], slant.clone().add(UP), tiles, model.tiles(slant.x, slant.z))
    model.flat([side.at(0, tip, PORCH), side.at(s * edge, low, PORCH), side.at(s * edge, low, 0), side.at(0, tip, 0)], slant.clone().add(UP).negate(), PAINT.boards)
    model.beam(side.at(0, tip + 0.01, PORCH), side.at(s * edge, low + 0.01, PORCH), 0.05, 0.11, PAINT.white, out)
    model.beam(side.at(s * edge, low + 0.03, PORCH), side.at(s * edge, low + 0.03, 0), 0.05, 0.08, PAINT.white)
  }
  model.beam(side.at(0, tip + rise + 0.02, PORCH + 0.03), side.at(0, tip + rise + 0.02, meets(tip + rise)), 0.11, 0.08, tiles.clone().multiplyScalar(1.08))
}

/** Numbers the shader knows them by. Those of the other landmarks are their places in the list, below 999. */
const NUMBERS = new Map<string, number>()

/** Number the shader knows a landmark by, or -1 when nothing on the model is that landmark. */
export function modelNumber(id: string | null): number {
  if (!id) return -1
  return NUMBERS.get(id) ?? LANDMARKS.findIndex((l) => l.id === id)
}

export function createAddedHouse({ id, roofColor }: Landmark, plot: AddedPlot): THREE.BufferGeometry {
  const number = NUMBERS.get(id) ?? 1000 + NUMBERS.size
  NUMBERS.set(id, number)
  // Which windows are lit follows from its id, so that it is the same on every visit.
  const seed = [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7)
  const { site, roof } = layOut(plot)
  const tiles = new THREE.Color(roofColor)
  const { eaves } = roof
  const floors = Math.max(1, Math.round((eaves - BASE) / FLOOR))
  const model = new Model(number)
  model.face(site.plot.turn)

  site.corners.forEach(([, z], i) => {
    const side = site.side(model, i, seed + i)
    const front = z > 0 && site.corners[(i + 1) % 4][1] > 0
    wall(side, eaves, floors)
    const bays = Math.max(1, Math.floor((side.half * 2 - 0.5) / BAY))
    const spots: Point[] = isHut(plot) && front ? [[-1.08, 0.42], [1.08, 0.42]] : Array.from({ length: bays }, (_, k): Point => [(k - (bays - 1) / 2) * BAY, 0.78])
    for (let floor = 0; floor < floors; floor++) {
      const y = BASE + floor * FLOOR
      for (const [u, wide] of spots) if (!front || floor > 0 || Math.abs(u) > 0.7) pane(side, u, wide, y + 0.32, y + 0.94)
      if (isHut(plot) && front && floor > 0) pane(side, 0, 0.78, y + 0.4, y + 0.94)
    }
    if (front) {
      door(side)
      porch(side, porchOf(plot), roof, tiles)
    } else if (bays > 1) side.machine(bays % 2 === 0 ? 0 : BAY / 2, BASE + 0.32, 0)
  })
  boards(model, roof, PAINT.boards, 0.13)
  return site.finish(model, [roof], tiles, number)
}

/** Its first code, on the gable over the door. Null for one without a code, or with one too long to read there. */
export function addedSign({ codes }: Landmark, plot: AddedPlot): Sign | null {
  const code = codes?.[0]
  if (!code || code.length > 5) return null
  const { site } = layOut(plot)
  const half = porchOf(plot)
  const high = half * PITCH * 0.62
  return {
    at: site.point(0, BEAM[1] + 0.02 + high / 2, plot.half[1] * SCALE + COLUMNS + 0.06),
    wide: half,
    high,
    turn: site.facing(0, 1),
    ink: '#3a3f45',
    lines: [{ text: code, size: 0.86, y: 0.54 }],
  }
}
