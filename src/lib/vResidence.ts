import * as THREE from 'three'
import { V_RESIDENCE_NORTH, V_RESIDENCE_SOUTH } from '../data/campus'
import type { MapPoint, Plot } from '../data/types'
import { PAINT, Side, Site, outlineOf, type Sign } from './facade'
import { Model } from './model'

/*
 * V Residence: two tall blocks of flats over open parking, with windows that stand out in a saw-tooth and reddish
 * columns between them. After photographs and the view from above on Google Maps, looked at for reference only.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from the centre of each plot,
 * and heights in world units.
 */

const GROUND = 0.85
const FLOOR = 0.72
const FLOORS = 7
const TOP = GROUND + FLOOR * FLOORS

const CREAM = new THREE.Color('#e6dcc6')
const RED = new THREE.Color('#a9685a')
const TEAL = new THREE.Color('#4f8f96')
const SHADOW = new THREE.Color('#4a3f3a')

/** A long side: bays of glass on every floor, each deeper at one end than at the other. */
function bays(side: Side) {
  const { half, model } = side
  const out = side.at(0, 0, 1).sub(side.at(0, 0, 0))
  const count = Math.max(1, Math.round((half * 2) / 1.5))
  const width = (half * 2) / count
  side.panel(-half, half, GROUND, TOP, 0, CREAM)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    const [a, b] = [u - width * 0.36, u + width * 0.36]
    const [da, db] = i % 2 ? [0.3, 0.06] : [0.06, 0.3]
    const face = (y0: number, y1: number, color: THREE.Color) =>
      model.flat([side.at(a, y0, da), side.at(b, y0, db), side.at(b, y1, db), side.at(a, y1, da)], out, color)
    for (let floor = 0; floor < FLOORS; floor++) {
      const y = GROUND + floor * FLOOR
      face(y + 0.08, y + 0.24, CREAM)
      face(y + 0.24, y + 0.62, TEAL)
      face(y + 0.62, y + FLOOR, PAINT.white)
      face(y, y + 0.08, PAINT.white)
      for (const [end, d, way] of [[a, da, -1], [b, db, 1]]) {
        const sideways = side.at(end + way, 0, 0).sub(side.at(end, 0, 0))
        model.flat([side.at(end, y, 0), side.at(end, y, d), side.at(end, y + FLOOR, d), side.at(end, y + FLOOR, 0)], sideways, PAINT.white)
      }
      // The mullions.
      for (const t of [0.33, 0.66]) {
        const [x, d] = [a + (b - a) * t, da + (db - da) * t + 0.012]
        model.beam(side.at(x, y + 0.24, d), side.at(x, y + 0.62, d), 0.03, 0.03, PAINT.white)
      }
    }
  }
  for (let i = 0; i <= count; i++) {
    const u = -half + i * width
    side.block(u - 0.07, u + 0.07, 0, TOP, 0, 0.12, RED)
  }
}

/** An end: plain, with two rows of windows and reddish stripes. */
function end(side: Side) {
  const { half } = side
  side.panel(-half, half, GROUND, TOP, 0, CREAM)
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = GROUND + floor * FLOOR
    for (const u of [-half / 2, half / 2]) side.glass(u - 0.42, u + 0.42, y + 0.2, y + 0.56, 0.015, 3)
    side.block(-half, half, y - 0.03, y + 0.03, 0, 0.05, PAINT.white)
  }
  for (const u of [-half + 0.14, 0, half - 0.14]) side.block(u - 0.12, u + 0.12, 0, TOP, 0, 0.09, RED)
}

/** The open ground floor, with its columns. */
function parking(side: Side) {
  const { half } = side
  const count = Math.max(1, Math.round((half * 2) / 1.5))
  side.panel(-half, half, 0, GROUND, -0.45, SHADOW)
  for (let i = 0; i <= count; i++) side.column(-half + (i * half * 2) / count, 0, GROUND, -0.02, 0.1, RED)
  side.block(-half, half, GROUND - 0.12, GROUND, -0.45, 0.14, PAINT.white)
  side.block(-half, half, TOP, TOP + 0.26, -0.1, 0.1, CREAM)
}

function create(plot: Plot, id: number): THREE.BufferGeometry {
  const site = new Site(plot)
  const model = new Model(id)
  model.face(plot.turn)
  for (let i = 0; i < site.corners.length; i++) {
    const side = site.side(model, i, 980 + i)
    const out = side.at(0, 0, 1).sub(side.at(0, 0, 0))
    if (Math.abs(out.z) > 0.5) bays(side)
    else {
      end(side)
      // The white board that the name is on, on the east end.
      if (out.x > 0.5) side.block(-1.45, 1.45, TOP - 1.3, TOP - 0.1, 0.09, 0.13, PAINT.white)
    }
    parking(side)
  }
  model.slab(outlineOf(plot.walls), TOP - 0.02, TOP + 0.04, PAINT.coping)
  // The frame on the roof.
  const [west, north, east, south] = plot.walls
  for (let x = west + 8; x <= east - 8; x += 14) {
    model.slab(outlineOf([x, north + 8, x + 2, south - 8]), TOP + 0.34, TOP + 0.4, PAINT.timber)
    for (const z of [north + 9, south - 9]) model.post((x + 1) * 0.1, z * 0.1, TOP, TOP + 0.36, 0.07, PAINT.timber)
  }
  return site.finish(model, [], CREAM, id)
}

/** One model for each block, by footprint. */
export const V_RESIDENCE_MODELS = [V_RESIDENCE_SOUTH, V_RESIDENCE_NORTH].map((plot) => ({
  footprint: plot.footprint,
  create: (_tiles: THREE.Color, id: number) => create(plot, id),
  top: (_at: MapPoint) => TOP + 0.45,
}))

/** The name and letter of each block, on the end that faces the drive. */
export const V_RESIDENCE_SIGNS: Sign[] = [
  { plot: V_RESIDENCE_NORTH, letter: 'A' },
  { plot: V_RESIDENCE_SOUTH, letter: 'B' },
].map(({ plot, letter }) => {
  const site = new Site(plot)
  return {
    at: site.point(plot.walls[2] * 0.1 + 0.16, TOP - 0.7, 0),
    wide: 2.6,
    high: 1.1,
    turn: site.facing(1, 0),
    ink: '#6d3b31',
    lines: [
      { text: 'V RESIDENCE', size: 0.3, y: 0.24 },
      { text: `BUILDING ${letter}`, size: 0.36, y: 0.7 },
    ],
  }
})
