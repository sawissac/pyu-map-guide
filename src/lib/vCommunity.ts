import * as THREE from 'three'
import { V_BLUE, V_KIOSKS, V_KUMA, V_LUMDEE, V_MINDSPACE, V_PAVILION, V_ROW, V_SHABU, V_SHEDS, V_SOUTH, V_STORE, V_YARD } from '../data/campus'
import type { MapPoint, Plot } from '../data/types'
import { PAINT, Site, outlineOf, type Point, type Side, type Sign } from './facade'
import { Model, UP, V } from './model'

/*
 * V Community: restaurants behind screens of woven timber, with a balcony over the garden and a small round tower in it, a
 * red footbridge that ends in a round pavilion, a long row of four storeys, and low shops around the car park. After
 * photographs, street view and the view from above on Google Maps, looked at for reference only.
 *
 * x runs to the east and z to the south, but for a turn. Positions are in reference pixels from the centre of each plot,
 * and heights in world units.
 */

const PX = 0.1
const DOWN = V(0, -1, 0)
const color = (hex: string) => new THREE.Color(hex)

const SAND = color('#dccbab')
const SAND_EDGE = color('#efe7d6')
const CREAM = color('#ece4cd')
const TAUPE = color('#9c8672')
const SLATS = ['#c4633a', '#ad5230', '#d07447', '#b85a38'].map(color)
const BACKING = color('#3b1f17')
const WOOD = color('#9c5a34')
const DARK_WOOD = color('#573627')
const RED = color('#c2262f')
const DEEP_RED = color('#94202a')
const CONE = color('#d8584a')
const CLAY_CONE = color('#b65c4c')
const ORANGE = color('#c9693a')
const TEAL = color('#3f7f86')
const BLACK = color('#2a2b2d')
const SHEET = color('#8f9396')
const SHEET_LIGHT = color('#c9cac5')
const GREEN = color('#5b7c6d')
const TURF = color('#5f9a3c')
const LOUVRE = color('#6e2a26')
const STEEL_BLUE = color('#7fa3bd')
const BLUE_ROOF = color('#3f6d9c')
const NAVY_ROOF = color('#34508a')
const LETTERS = color('#1f86c9')
const PLANK = color('#a9794f')
const THATCH = color('#a58f6b')
const TANK = color('#b9b2a4')

type Build = (model: Model, site: Site, id: number) => void
type Part = { plot: Plot; top: number; build: Build }

/** Something flat with a little thickness, over corners that go around: a roof sheet, an awning or a deck. */
function sheet(model: Model, corners: THREE.Vector3[], above: THREE.Color, edge = above, below = edge, thick = 0.06) {
  const middle = corners.reduce((sum, p) => sum.add(p), V(0, 0, 0)).multiplyScalar(1 / corners.length)
  const under = corners.map((p) => p.clone().setY(p.y - thick))
  model.flat(corners, UP, above)
  model.flat(under, DOWN, below)
  corners.forEach((a, i) => {
    const j = (i + 1) % corners.length
    const out = a.clone().add(corners[j]).multiplyScalar(0.5).sub(middle).setY(0)
    model.flat([a, corners[j], under[j], under[i]], out, edge)
  })
}

/** A sheet over a rectangle, given in reference pixels, with a height at each of its corners: from the north-west, clockwise. */
function roof(model: Model, [x0, z0, x1, z1]: number[], heights: [number, number, number, number], above: THREE.Color, edge?: THREE.Color, below?: THREE.Color) {
  const at: Point[] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
  sheet(model, at.map(([x, z], i) => V(x * PX, heights[i], z * PX)), above, edge, below)
}

/** A closed box over a rectangle in reference pixels. */
const box = (model: Model, walls: number[], y0: number, y1: number, paint: THREE.Color) => model.slab(outlineOf(walls), y0, y1, paint)

/** The four sides of a rectangular building, by where they look. */
function sidesOf(model: Model, site: Site, seed: number) {
  const [west, north, east, south] = [0, 1, 2, 3].map((i) => site.side(model, i, seed + i))
  return { west, north, east, south }
}

/** Where a spot of the plot, in reference pixels, lies along a side. */
const along = (side: Side, x: number, z: number) => side.near([x * PX, z * PX])

/** Between two spots along a side, the lower first. */
function span(side: Side, from: MapPoint, to: MapPoint): [number, number] {
  const [a, b] = [along(side, ...from), along(side, ...to)]
  return a < b ? [a, b] : [b, a]
}

/** A screen of woven timber on a dark frame. */
function screen(side: Side, [u0, u1]: [number, number], y0: number, y1: number, d: number) {
  side.block(u0, u1, y0, y1, 0, d, BACKING)
  const rows = Math.round((y1 - y0) / 0.066)
  const high = (y1 - y0) / rows
  const pieces = Math.max(1, Math.round((u1 - u0) / 0.5))
  const long = (u1 - u0) / pieces
  for (let row = 0; row < rows; row++) {
    const y = y0 + row * high
    for (let i = 0; i < pieces; i++) {
      // Every other strip passes behind the upright.
      const out = d + ((row + i) % 2 ? 0.05 : 0.02)
      side.block(u0 + i * long, u0 + (i + 1) * long, y + 0.008, y + high * 0.84, d, out, SLATS[(row * 3 + Math.floor(row / 3) + i) % SLATS.length])
    }
  }
  // The steel bars that hold it, and a post at both ends.
  for (const y of [y0 + (y1 - y0) * 0.34, y0 + (y1 - y0) * 0.67]) side.block(u0, u1, y - 0.012, y + 0.012, d, d + 0.06, BACKING)
  for (const u of [u0, u1]) side.block(u - 0.03, u + 0.03, y0, y1 + 0.03, 0, d + 0.07, BACKING)
}

/** A rail along a balcony: posts, and three thin bars. */
export function rail(model: Model, from: THREE.Vector3, to: THREE.Vector3, high: number, paint: THREE.Color) {
  const count = Math.max(1, Math.round(from.distanceTo(to) / 0.7))
  for (let i = 0; i <= count; i++) {
    const p = from.clone().lerp(to, i / count)
    model.beam(p, p.clone().setY(p.y + high), 0.035, 0.035, paint, V(0, 0, 1))
  }
  for (const share of [0.34, 0.67, 1]) {
    const up = V(0, high * share, 0)
    model.beam(from.clone().add(up), to.clone().add(up), share === 1 ? 0.05 : 0.025, share === 1 ? 0.04 : 0.025, paint)
  }
}

/** Points around a circle, in world units. */
const ring = (x: number, z: number, radius: number, sides: number, turn = 0): Point[] =>
  Array.from({ length: sides }, (_, i) => {
    const a = ((i + turn) / sides) * Math.PI * 2
    return [x + Math.cos(a) * radius, z + Math.sin(a) * radius]
  })

/** A band between two circles, one above the other: a wall when they are as wide, a cone when they are not. */
export function drum(model: Model, x: number, z: number, [r0, y0]: [number, number], [r1, y1]: [number, number], paint: THREE.Color | ((i: number) => THREE.Color), sides = 16) {
  const [low, high] = [ring(x, z, r0, sides), ring(x, z, r1, sides)]
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides
    const a = ((i + 0.5) / sides) * Math.PI * 2
    const slope = r0 === r1 ? 0 : (r0 - r1) / Math.abs(y1 - y0)
    model.flat(
      [V(low[i][0], y0, low[i][1]), V(low[j][0], y0, low[j][1]), V(high[j][0], y1, high[j][1]), V(high[i][0], y1, high[i][1])],
      V(Math.cos(a), slope, Math.sin(a)),
      typeof paint === 'function' ? paint(i) : paint,
    )
  }
}

/**
 * A round room on dark posts, with a balcony of upright planks around it, windows, and a roof like the petals of a flower
 * with a small one on top.
 */
function pavilion(model: Model, x: number, z: number, { radius, deck, eaves, tip, tiles }: { radius: number; deck: number; eaves: number; tip: number; tiles: THREE.Color }) {
  const sides = 16
  for (const [px, pz] of ring(x, z, radius * 0.62, 8)) model.column(px, pz, 0, deck, 0.06, DARK_WOOD)
  model.column(x, z, 0, deck, radius * 0.22, DARK_WOOD)
  // The floor, and the balcony, which leans out a little.
  model.level(ring(x, z, radius * 0.86, sides), deck - 0.04, 'below', DARK_WOOD)
  model.level(ring(x, z, radius * 0.9, sides), deck + 0.02, 'above', PLANK)
  drum(model, x, z, [radius * 0.86, deck - 0.05], [radius * 0.94, deck + 0.26], (i) => (i % 2 ? ORANGE : WOOD), 32)
  drum(model, x, z, [radius * 0.96, deck + 0.26], [radius * 0.96, deck + 0.31], DARK_WOOD, sides)
  // The room: a low wall, dark glass with curtains, and a beam.
  const room = radius * 0.68
  drum(model, x, z, [room, deck], [room, deck + 0.2], WOOD, sides)
  drum(model, x, z, [room, deck + 0.2], [room, eaves - 0.08], (i) => (i % 4 === 1 ? TEAL : PAINT.glass), sides)
  drum(model, x, z, [room + 0.01, eaves - 0.1], [room + 0.01, eaves], WOOD, sides)
  for (const [px, pz] of ring(x, z, room + 0.02, sides)) model.post(px, pz, deck, eaves, 0.045, DARK_WOOD)
  // The petals: every other one a little darker, with ribs between.
  const neck = eaves + (tip - eaves) * 0.72
  const petal = (i: number) => (i % 2 ? tiles : tiles.clone().multiplyScalar(0.88))
  model.level(ring(x, z, radius * 1.02, sides), eaves - 0.02, 'below', DARK_WOOD)
  drum(model, x, z, [radius * 1.02, eaves - 0.02], [radius * 1.02, eaves + 0.04], tiles.clone().multiplyScalar(0.75), sides)
  drum(model, x, z, [radius * 1.02, eaves + 0.04], [radius * 0.24, neck], petal, sides)
  ring(x, z, 1, sides).forEach(([px, pz]) => {
    const [dx, dz] = [px - x, pz - z]
    model.beam(V(x + dx * radius * 1.02, eaves + 0.05, z + dz * radius * 1.02), V(x + dx * radius * 0.24, neck + 0.01, z + dz * radius * 0.24), 0.03, 0.03, tiles.clone().multiplyScalar(0.72))
  })
  drum(model, x, z, [radius * 0.17, neck - 0.05], [radius * 0.17, neck + 0.1], DARK_WOOD, sides)
  drum(model, x, z, [radius * 0.3, neck + 0.08], [0.012, tip], petal, sides)
}

/** Windows between posts of brown timber, on a white foot. */
function shopFront(side: Side, [u0, u1]: [number, number], high: number, d = 0.015) {
  side.block(u0, u1, 0, 0.13, 0, d + 0.05, PAINT.white)
  side.panel(u0, u1, 0.13, high, d, WOOD)
  const count = Math.max(1, Math.round((u1 - u0) / 0.92))
  const wide = (u1 - u0) / count
  for (let i = 0; i < count; i++) {
    const u = u0 + i * wide
    // A door now and then, down to the floor.
    if (i % 4 === 2) side.panel(u + 0.1, u + wide - 0.1, 0.08, high - 0.12, d + 0.055, DARK_WOOD)
    side.glass(u + 0.1, u + wide - 0.1, i % 4 === 2 ? 0.14 : 0.27, high - 0.14, d + 0.06, i % 4 === 2 ? 2 : 3)
    side.block(u - 0.05, u + 0.05, 0.13, high, d, d + 0.06, DARK_WOOD)
  }
}

const GROUND = 0.88
const EAVES = 1.72

/** The restaurant with the balcony. Its small round tower stands in the garden front. */
const lumdee: Build = (model, site) => {
  const { west, north, east, south } = sidesOf(model, site, 1210)
  for (const side of [west, north, south]) side.panel(-side.half, side.half, 0, EAVES, 0, PAINT.white)
  // The front: a screen on both ends, and a white wall with timber windows set back under an awning between them.
  const [first, middle, last] = [span(west, [-29, -14], [-29, 1]), span(west, [-29, 1], [-29, 20]), span(west, [-29, 20], [-29, 43])]
  screen(west, first, 0, 2.02, 0.22)
  screen(west, last, 0, 1.86, 0.16)
  // An oval board for the name, on the screen beside the ramp.
  const board = (first[0] + first[1]) / 2
  const oval = (wide: number, high: number, d: number, paint: THREE.Color) =>
    model.flat(ring(0, 0, 1, 24).map(([a, b]) => west.at(board + a * wide, 1.62 + b * high, d)), west.at(0, 0, 1).sub(west.at(0, 0, 0)), paint)
  oval(0.62, 0.25, 0.285, BLACK)
  oval(0.6, 0.23, 0.295, PAINT.white)
  west.panel(...middle, GROUND, EAVES, 0.01, WOOD)
  west.glass(middle[0] + 0.12, middle[1] - 0.62, 1.02, 1.5, 0.02, 5, 2)
  west.panel(middle[1] - 0.5, middle[1], GROUND, EAVES, 0.02, PAINT.white)
  west.glass(middle[0] + 0.15, middle[0] + 0.8, 0.05, 0.72, 0.02, 2)
  const awning = (u0: number, u1: number, y: number, d: number, paint: THREE.Color) =>
    sheet(model, [west.at(u0, y, 0), west.at(u1, y, 0), west.at(u1, y - 0.13, d), west.at(u0, y - 0.13, d)], paint, BLACK, BLACK)
  awning(...middle, GROUND + 0.06, 0.62, SHEET)
  // The south side: plain white, with a strip of slats at the corner.
  screen(south, [south.half - 0.5, south.half], 0, 1.8, 0.05)
  for (const u of [-1.6, -0.5, 0.6]) south.glass(u - 0.3, u + 0.3, 1.05, 1.45, 0.012, 2)
  north.glass(-1.5, 1.5, 1.0, 1.45, 0.012, 5)
  // The garden front: a shop front below, and an open balcony with a rail above.
  const { half } = east
  shopFront(east, [-half, half], GROUND - 0.06)
  east.panel(-half, half, GROUND, EAVES, -0.7, DARK_WOOD)
  for (let u = -half + 0.5; u < half - 0.3; u += 1.1) east.glass(u, u + 0.7, GROUND + 0.18, EAVES - 0.16, -0.68, 3)
  east.level(-half, half, GROUND + 0.02, -0.7, 0.34, 'above', PLANK)
  east.block(-half, half, GROUND - 0.09, GROUND + 0.02, 0, 0.36, DARK_WOOD)
  rail(model, east.at(-half, GROUND + 0.02, 0.32), east.at(half, GROUND + 0.02, 0.32), 0.27, DARK_WOOD)
  for (let i = 0; i <= 6; i++) {
    const p = east.at(THREE.MathUtils.lerp(-half + 0.05, half - 0.05, i / 6), 0, 0.3)
    model.post(p.x, p.z, 0, EAVES + 0.02, 0.06, DARK_WOOD)
  }
  // Lanterns over the balcony.
  ;['#d9a13b', '#5e9b6a', '#c9527a', '#d9a13b', '#4f8fb0', '#c9527a'].forEach((hex, i) => {
    const p = east.at(THREE.MathUtils.lerp(-half + 0.5, half - 0.5, i / 5), 0, 0.08)
    model.column(p.x, p.z, EAVES - 0.34, EAVES - 0.16, 0.05, color(hex))
  })
  // The roofs, seen from above: two sheets of sand with a step between them, which fall to the garden.
  roof(model, [-28, -15, 34, 14], [2.0, 1.82, 1.82, 2.0], SAND, SHEET, DARK_WOOD)
  roof(model, [-30, 13, 34, 46], [1.93, 1.75, 1.75, 1.93], SAND, SHEET, DARK_WOOD)
  for (const x of [-18, -8, 2, 12, 22]) model.beam(V(x * PX, 1.98 - (x + 29) * 0.0028, -15 * PX), V(x * PX, 1.98 - (x + 29) * 0.0028, 13 * PX), 0.025, 0.05, SAND_EDGE)
  for (const x of [-20, -9, 2, 13, 24]) model.beam(V(x * PX, 1.91 - (x + 29) * 0.0028, 13 * PX), V(x * PX, 1.91 - (x + 29) * 0.0028, 46 * PX), 0.025, 0.05, SAND_EDGE)
  // Flues of the kitchen.
  for (const x of [-22, -18]) model.column(x * PX, -8 * PX, 1.9, 2.24, 0.06, SHEET_LIGHT)
  pavilion(model, 33 * PX, -13 * PX, { radius: 0.78, deck: GROUND, eaves: 1.74, tip: 2.42, tiles: CLAY_CONE })
}

/** The restaurant north of it: a tall screen at the front, the ramp, and a timber upper floor over the garden. */
const shabu: Build = (model, site) => {
  const { west, north, east, south } = sidesOf(model, site, 1220)
  for (const side of [west, north, south]) side.panel(-side.half, side.half, 0, EAVES, 0, CREAM)
  screen(west, span(west, [-36, -15], [-36, 5]), 0, 2.1, 0.24)
  // The blank white board on the screen.
  const board = span(west, [-36, -9], [-36, 2])
  west.block(board[0], board[1], 1.5, 1.86, 0.29, 0.34, PAINT.white)
  // The way in, at the head of a ramp covered in green turf between red rails.
  const [d0, d1] = span(west, [-36, 6], [-36, 13])
  west.panel(d0, d1, 0, 1.5, 0.012, DARK_WOOD)
  west.glass(d0 + 0.06, d1 - 0.06, 0.62, 1.3, 0.02, 2)
  sheet(model, [V(-3.6, 0.6, 0.6), V(-5.3, 0.04, 0.6), V(-5.3, 0.04, 1.25), V(-3.6, 0.6, 1.25)], TURF, DARK_WOOD, DARK_WOOD, 0.05)
  for (const z of [0.6, 1.25]) rail(model, V(-5.3, 0.04, z), V(-3.6, 0.6, z), 0.26, RED)
  roof(model, [-41, 5, -34, 14.5], [1.58, 1.64, 1.64, 1.58], SHEET, BLACK, BLACK)
  for (const u of [-2.4, -0.8, 0.8, 2.4]) north.glass(u - 0.35, u + 0.35, 1.05, 1.42, 0.012, 2)
  // The garden front: windows all along below, and a balcony before a timber room above.
  const { half } = east
  shopFront(east, [-half, half], GROUND - 0.06)
  east.panel(-half, half, GROUND, EAVES, 0, ORANGE.clone().multiplyScalar(0.72))
  for (let i = 0; i < 4; i++) east.glass(-half + 0.12 + i * 0.72, -half + 0.72 + i * 0.72, GROUND + 0.12, EAVES - 0.02, 0.015, 3, 2)
  east.level(-half, half, GROUND + 0.02, 0, 0.62, 'above', PLANK)
  east.block(-half, half, GROUND - 0.08, GROUND + 0.02, 0, 0.64, DARK_WOOD)
  rail(model, east.at(-half, GROUND + 0.02, 0.6), east.at(half, GROUND + 0.02, 0.6), 0.27, DARK_WOOD)
  for (const u of [-half + 0.04, 0, half - 0.04]) {
    const p = east.at(u, 0, 0.6)
    model.post(p.x, p.z, 0, 1.76, 0.06, DARK_WOOD)
  }
  // Towards the round tower, timber above and windows below.
  const [w0, w1] = span(south, [-2, 15], [36, 15])
  shopFront(south, [w0, w1], GROUND - 0.06)
  south.panel(w0, w1, GROUND, EAVES, 0.012, WOOD)
  for (let i = 0; i < 4; i++) south.glass(w0 + 0.14 + i * 0.95, w0 + 0.84 + i * 0.95, GROUND + 0.16, EAVES - 0.1, 0.02, 3, 2)
  // A low gable along the building, wide over the balcony.
  sheet(model, [V(-3.7, 1.78, -1.75), V(4.6, 1.72, -1.75), V(4.6, 2.12, 0), V(-3.7, 2.18, 0)], SAND, SHEET, DARK_WOOD)
  sheet(model, [V(-3.7, 2.18, 0), V(4.6, 2.12, 0), V(4.6, 1.72, 1.75), V(-3.7, 1.78, 1.75)], SAND, SHEET, DARK_WOOD)
  model.beam(V(-3.7, 2.2, 0), V(4.6, 2.14, 0), 0.14, 0.05, SAND_EDGE)
  for (const x of [-3.58, 3.6]) model.flat([V(x, 1.7, -1.5), V(x, 2.1, 0), V(x, 1.7, 1.5)], V(Math.sign(x), 0, 0), WOOD)
  for (const z of [-0.9, -0.6]) model.column(-3.1, z, 1.9, 2.4, 0.055, SHEET_LIGHT)
  // The old truck that sells coffee, beside the terrace.
  const [tx, tz] = [55, -4]
  box(model, [tx - 5, tz - 8, tx + 5, tz + 5], 0.16, 0.62, SAND_EDGE)
  box(model, [tx - 5.1, tz - 8.1, tx + 5.1, tz + 5.1], 0.2, 0.36, PLANK)
  box(model, [tx - 5.6, tz - 8.8, tx + 5.6, tz + 5.8], 0.86, 0.92, SAND_EDGE)
  for (const [x, z] of [[-4.6, -7.6], [4.6, -7.6], [-4.6, 4.6], [4.6, 4.6]]) model.post((tx + x) * PX, (tz + z) * PX, 0.6, 0.88, 0.05, PLANK)
  box(model, [tx - 4, tz + 5, tx + 4, tz + 10], 0.16, 0.66, PAINT.white)
  box(model, [tx - 3.6, tz + 10, tx + 3.6, tz + 15], 0.16, 0.42, PAINT.white)
  box(model, [tx - 3.7, tz + 9.9, tx + 3.7, tz + 10.2], 0.44, 0.62, PAINT.glass)
  for (const x of [-4.4, 4.4]) for (const z of [-5, 12]) box(model, [tx + x - 0.9, tz + z - 1.7, tx + x + 0.9, tz + z + 1.7], 0, 0.3, BLACK)
}

/** The red footbridge over the car park, and the pavilion at its end. In line with the building south of it. */
const bridge: Build = (model) => {
  const [from, to, wide, deck] = [-14.2, -0.9, 0.52, 1.02]
  const z = -0.45
  // The deck, its red beams, and a lattice of crossed bars for a rail.
  sheet(model, [V(from, deck, z - wide / 2), V(to, deck, z - wide / 2), V(to, deck, z + wide / 2), V(from, deck, z + wide / 2)], DEEP_RED.clone().multiplyScalar(1.15), RED, DEEP_RED, 0.09)
  const bays = Math.round((to - from) / 0.42)
  const step = (to - from) / bays
  for (const s of [-1, 1]) {
    const edge = z + (s * wide) / 2
    for (const y of [deck + 0.03, deck + 0.33]) model.beam(V(from, y, edge), V(to, y, edge), 0.045, 0.045, RED)
    for (let i = 0; i <= bays; i++) {
      const x = from + i * step
      model.beam(V(x, deck, edge), V(x, deck + 0.34, edge), 0.035, 0.035, RED, V(0, 0, 1))
      if (i === bays) continue
      model.beam(V(x, deck + 0.05, edge), V(x + step, deck + 0.31, edge), 0.024, 0.024, RED)
      model.beam(V(x, deck + 0.31, edge), V(x + step, deck + 0.05, edge), 0.024, 0.024, RED)
    }
  }
  // Tall posts in pairs on concrete feet, clear of the drive. Lights hang from one to the next.
  const pairs = [-13.9, -11.3, -7.4, -4.6, -1.9]
  for (const x of pairs) {
    for (const s of [-1, 1]) {
      const foot = z + s * (wide / 2 + 0.07)
      model.post(x, foot, 0, 1.78, 0.1, RED)
      model.post(x, foot, 0, 0.13, 0.22, PAINT.coping)
    }
    model.beam(V(x, deck - 0.12, z - wide / 2 - 0.1), V(x, deck - 0.12, z + wide / 2 + 0.1), 0.07, 0.09, RED)
  }
  model.beam(V(-4.6, 1.76, z - wide / 2 - 0.07), V(-4.6, 1.76, z + wide / 2 + 0.07), 0.07, 0.07, RED)
  pairs.slice(1).forEach((x, i) => {
    const before = pairs[i]
    const sag = (t: number) => V(before + (x - before) * t, 1.74 - 0.22 * Math.sin(Math.PI * t), z - wide / 2 - 0.07)
    for (let k = 0; k < 6; k++) model.beam(sag(k / 6), sag((k + 1) / 6), 0.015, 0.015, BLACK)
  })
  // The west end turns down to the ground in a round stair.
  const [cx, cz] = [from - 0.05, z - 0.62]
  const steps = 14
  const turnOf = (i: number) => Math.PI / 2 + (i / steps) * Math.PI * 1.25
  for (let i = 0; i < steps; i++) {
    const [a, b] = [turnOf(i), turnOf(i + 1)]
    const y = deck * (1 - (i + 1) / (steps + 1))
    const at = (angle: number, r: number, h = y) => V(cx + Math.cos(angle) * r, h, cz + Math.sin(angle) * r)
    sheet(model, [at(a, 0.36), at(a, 0.86), at(b, 0.86), at(b, 0.36)], RED, DEEP_RED, DEEP_RED, 0.07)
    model.beam(at(a, 0.86, y + 0.38), at(b, 0.86, y + 0.38 - deck / (steps + 1)), 0.035, 0.035, RED)
    if (i % 2 === 0) model.beam(at(a, 0.86), at(a, 0.86, y + 0.38), 0.025, 0.025, RED, V(0, 0, 1))
  }
  // Straight stairs to the path, by the pavilion.
  for (let i = 0; i < 9; i++) {
    const [x, y] = [-3.9 + i * 0.2, 0.1 + i * 0.1]
    sheet(model, [V(x, y, z + 0.34), V(x + 0.21, y, z + 0.34), V(x + 0.21, y, z + 0.76), V(x, y, z + 0.76)], RED, DEEP_RED)
  }
  rail(model, V(-3.9, 0.1, z + 0.76), V(-2.1, 1.0, z + 0.76), 0.28, RED)
  pavilion(model, 0, 0, { radius: 1.28, deck: 1.0, eaves: 1.74, tip: 2.5, tiles: CONE })
}

/** The flat-roofed building south of the bridge. */
const southern: Build = (model, site) => {
  const { west, north, east, south } = sidesOf(model, site, 1240)
  const TOP = 1.02
  for (const side of [west, north, east, south]) {
    side.panel(-side.half, side.half, 0, TOP, 0, CREAM)
    side.block(-side.half, side.half, 0, 0.1, 0, 0.03, TAUPE)
  }
  // Fronts of glass, of timber, and of old planks stood on end like books.
  const books = (side: Side, u0: number, u1: number) => {
    side.panel(u0, u1, 0.12, 0.84, 0.01, BACKING)
    const tones = ['#c9bda2', '#8a7a63', '#e0d8c4', '#a4917a', '#6f6456'].map(color)
    for (let u = u0 + 0.03, i = 0; u < u1 - 0.05; u += 0.075, i++) side.block(u, u + 0.055, 0.14, 0.82, 0.01, 0.04, tones[(i * 3) % tones.length])
  }
  const fronts = (side: Side, list: ('glass' | 'books' | 'wall' | 'wood')[]) => {
    const wide = (side.half * 2) / list.length
    list.forEach((kind, i) => {
      const [a, b] = [-side.half + i * wide + 0.05, -side.half + (i + 1) * wide - 0.05]
      if (kind === 'glass') side.glass(a, b, 0.1, 0.86, 0.02, 4)
      else if (kind === 'books') books(side, a, b)
      else if (kind === 'wood') side.panel(a, b, 0.1, 0.86, 0.015, TAUPE)
      side.block(a - 0.08, a - 0.02, 0, TOP, 0, 0.05, BLACK)
    })
  }
  fronts(north, ['books', 'glass', 'wall', 'wood', 'glass', 'wall'])
  fronts(west, ['glass', 'books', 'glass'])
  fronts(south, ['wall', 'glass', 'wall', 'wall', 'glass', 'wall', 'wood'])
  fronts(east, ['wall', 'glass', 'wall'])
  // The mural beside the path: a rainbow, the sea and a crowd of bright figures.
  const [m0, m1] = [north.half - 1.42, north.half - 0.04]
  north.block(m0, m1, 0.06, 0.9, 0, 0.05, color('#e9c7b4'))
  ;['#d9483b', '#e98b36', '#f0ce4a', '#6bb35c', '#4a94c9'].forEach((hex, i) => north.panel(m0 + 0.02 + i * 0.07, m0 + 0.08 + i * 0.07, 0.42, 0.88 - i * 0.05, 0.06, color(hex)))
  north.panel(m0 + 0.4, m1 - 0.02, 0.08, 0.3, 0.06, color('#4fa9d6'))
  ;['#8c5fb0', '#e36f9b', '#3c4a8c', '#e98b36', '#5aa66b', '#c9423d', '#7ec4d8'].forEach((hex, i) => north.panel(m0 + 0.45 + i * 0.125, m0 + 0.55 + i * 0.125, 0.2 + (i % 3) * 0.05, 0.5 + ((i * 5) % 4) * 0.08, 0.066, color(hex)))
  // Concrete pots with ferns, in a row between the path and the bridge.
  for (let x = -38; x <= 22; x += 6) {
    box(model, [x - 1.3, -35.6, x + 1.3, -33.2], 0, 0.17, PAINT.coping)
    drum(model, x * PX, -34.4 * PX, [0.07, 0.17], [0.17, 0.32], color('#6f9a45'), 7)
    drum(model, x * PX, -34.4 * PX, [0.17, 0.32], [0.01, 0.46], color('#84ad4f'), 7)
  }
  // Corrugated awnings over the path in the north and along the west.
  roof(model, [-45, -31, 26, -19], [0.9, 0.9, 1.08, 1.08], SHEET_LIGHT, BLACK, color('#d9c795'))
  for (let x = -43; x <= 25; x += 11.2) model.beam(V(x * PX, 0.95, -20 * PX), V(x * PX, 0.8, -30.5 * PX), 0.05, 0.06, BLACK)
  for (let x = -43; x <= 25; x += 22.4) model.post(x * PX, -30 * PX, 0, 0.86, 0.045, BLACK)
  roof(model, [-49, -19, -41, 22], [0.92, 1.06, 1.06, 0.92], SHEET_LIGHT, BLACK, BLACK)
  // The board with the letter, on the edge of the awning, which would cover it on the wall.
  box(model, [-10.6, -31.7, -5.4, -31], 0.86, 1.38, CREAM)
  // The flat roof, with a white rim, seams, a skylight, and the round emblem.
  box(model, [-43, -21, 43, 21], TOP, TOP + 0.16, SAND_EDGE)
  box(model, [-41.5, -19.5, 41.5, 19.5], TOP + 0.1, TOP + 0.18, SAND)
  const flat = TOP + 0.18
  for (let x = -30; x <= 36; x += 11) model.beam(V(x * PX, flat, -19 * PX), V(x * PX, flat, 19 * PX), 0.02, 0.03, SAND_EDGE)
  box(model, [-8, -13, 3, 9], flat, flat + 0.07, SAND_EDGE)
  box(model, [-7, -12, 2, 8], flat + 0.02, flat + 0.08, PAINT.glass)
  for (let z = -8; z <= 6; z += 4) model.beam(V(-7 * PX, flat + 0.09, z * PX), V(2 * PX, flat + 0.09, z * PX), 0.03, 0.02, TAUPE)
  model.beam(V(-2.5 * PX, flat + 0.09, -12 * PX), V(-2.5 * PX, flat + 0.09, 8 * PX), 0.03, 0.02, TAUPE)
  for (const [radius, paint] of [[0.86, TAUPE], [0.78, SAND], [0.5, TAUPE], [0.42, SAND], [0.2, TAUPE]] as const) {
    model.level(ring(-27 * PX, 0, radius, 24), flat + 0.012 + (0.9 - radius) * 0.02, 'above', paint)
  }
  for (const [x, z] of ring(-27 * PX, 0, 0.64, 12)) model.level(ring(x, z, 0.06, 6), flat + 0.03, 'above', TAUPE)
  for (const x of [14, 22, 30]) box(model, [x, 12, x + 4, 15], flat, flat + 0.16, SHEET_LIGHT)
}

/** The long row: four storeys under a roof that climbs to the front. */
const row: Build = (model, site) => {
  const { west, north, east, south } = sidesOf(model, site, 1250)
  const [FLOOR, LOW, HIGH] = [0.76, 3.1, 3.62]
  /** Height of the roof over a spot, by how far east it is. */
  const lift = (x: number) => THREE.MathUtils.lerp(LOW, HIGH, (x + 18) / 36)
  west.panel(-west.half, west.half, 0, LOW, 0, SAND_EDGE)
  east.panel(-east.half, east.half, 0, HIGH, 0, SAND_EDGE)
  for (const [side, z, out] of [[south, 48, 1], [north, -48, -1]] as const) {
    model.flat([V(-1.8, 0, z * PX), V(1.8, 0, z * PX), V(1.8, HIGH, z * PX), V(-1.8, LOW, z * PX)], V(0, 0, out), SAND_EDGE)
    // Louvres of dark red wood in pairs, one more at the top on the higher side, and a shutter on the ground.
    const louvres = (x: number, y: number) => {
      const [u0, u1] = span(side, [x - 6.4, z], [x + 6.4, z])
      side.block(u0, u1, y, y + 0.46, 0, 0.03, LOUVRE.clone().multiplyScalar(0.7))
      for (let i = 0; i < 9; i++) side.block(u0 + 0.03, u1 - 0.03, y + 0.02 + i * 0.049, y + 0.052 + i * 0.049, 0.03, 0.05, LOUVRE)
      side.block((u0 + u1) / 2 - 0.02, (u0 + u1) / 2 + 0.02, y, y + 0.46, 0.03, 0.055, LOUVRE.clone().multiplyScalar(0.7))
    }
    for (const floor of [1, 2]) for (const x of [-5.5, 9]) louvres(x, floor * FLOOR + 0.1)
    louvres(9, 3 * FLOOR + 0.12)
    const [s0, s1] = span(side, [-12, z], [15, z])
    side.panel(s0, s1, 0.05, 0.6, 0.012, TAUPE.clone().lerp(SAND_EDGE, 0.45))
    for (let y = 0.12; y < 0.6; y += 0.08) side.panel(s0, s1, y, y + 0.012, 0.016, TAUPE)
  }
  // The front: bays between white piers, with brown windows and a balcony on each upper floor, and shops below.
  const bays = 12
  const wide = (east.half * 2) / bays
  for (let i = 0; i < bays; i++) {
    const u = -east.half + i * wide
    east.glass(u + 0.09, u + wide - 0.09, 0.08, 0.6, 0.012, 3)
    for (let floor = 1; floor < 4; floor++) {
      const y = floor * FLOOR
      east.panel(u + 0.1, u + wide - 0.1, y + 0.05, y + 0.66, 0.01, LOUVRE)
      east.glass(u + 0.17, u + wide - 0.17, y + 0.24, y + 0.6, 0.02, 2)
      east.block(u + 0.1, u + wide - 0.1, y + 0.02, y + 0.2, 0, 0.12, TAUPE)
    }
  }
  for (let i = 0; i <= bays; i++) {
    const u = -east.half + i * wide
    east.block(u - 0.06, u + 0.06, 0, HIGH, 0, 0.16, PAINT.white)
  }
  for (let floor = 1; floor < 4; floor++) east.block(-east.half, east.half, floor * FLOOR - 0.05, floor * FLOOR + 0.02, 0, 0.14, PAINT.white)
  // The tall sign by the southern corner.
  east.block(east.half - 1.28, east.half - 0.1, 0.98, 3.2, 0.16, 0.24, PAINT.white)
  // The back: rows of small windows.
  for (let i = 0; i < bays; i++) {
    const u = -west.half + (i + 0.5) * wide
    for (let floor = 0; floor < 4; floor++) west.glass(u - 0.2, u + 0.2, floor * FLOOR + 0.25, floor * FLOOR + 0.56, 0.012, 2)
    if (i % 2) west.machine(u + 0.3, FLOOR + 0.1, 0)
  }
  // The awning over the shops, on thin posts.
  roof(model, [18, -46, 27, 47], [0.78, 0.68, 0.68, 0.78], SHEET_LIGHT, BLACK, BLACK)
  for (let z = -45; z <= 46; z += 13) model.post(26 * PX, z * PX, 0, 0.66, 0.04, BLACK)
  // The roof, in two parts with a gap between, and the row of dark panels across it.
  const part = (z0: number, z1: number) => roof(model, [-20, z0, 21, z1], [lift(-20) + 0.08, lift(21) + 0.08, lift(21) + 0.08, lift(-20) + 0.08], SAND, SAND_EDGE, PAINT.white)
  part(-50, -31)
  part(-29.5, 50)
  for (let z = -20; z <= 44; z += 8) model.beam(V(-2, lift(-20) + 0.09, z * PX), V(2.1, lift(21) + 0.09, z * PX), 0.02, 0.03, SAND_EDGE)
  for (let i = 0; i < 6; i++) {
    const [x0, x1] = [-11 + i * 4, -7.4 + i * 4]
    sheet(model, [V(x0 * PX, lift(x0) + 0.15, 1.7), V(x1 * PX, lift(x1) + 0.15, 1.7), V(x1 * PX, lift(x1) + 0.15, 2.2), V(x0 * PX, lift(x0) + 0.15, 2.2)], BLACK, PAINT.coping)
  }
}

/** Low offices in cream and brown, with cars under a thin roof before them. */
const kuma: Build = (model, site) => {
  const { west, north, east, south } = sidesOf(model, site, 1260)
  const TOP = 0.98
  for (const side of [west, east, south]) side.panel(-side.half, side.half, 0, TOP, 0, CREAM)
  // Panels of cream and brown by turns, each brown one beside a door and a dark blind. Black slats close the middle.
  const { half } = north
  const wide = (half * 2) / 7
  for (let i = 0; i < 7; i++) {
    const [a, b] = [-half + i * wide, -half + (i + 1) * wide]
    north.panel(a, b, 0, TOP, 0, i % 2 ? TAUPE.clone().multiplyScalar(0.86) : CREAM)
    if (i === 3) {
      north.panel(a, b, 0, TOP, 0.004, SHEET)
      for (let u = a + 0.03; u < b; u += 0.09) north.block(u, u + 0.04, 0, TOP, 0.004, 0.05, BLACK)
    } else if (i % 2 === 0) {
      north.panel(a + 0.05, a + 0.22, 0.04, 0.6, 0.012, color('#24443f'))
      north.panel(a + 0.25, b - 0.04, 0.04, 0.62, 0.012, PAINT.white)
      north.glass(a + 0.28, b - 0.07, 0.07, 0.59, 0.018, 1)
    }
  }
  for (const u of [-0.9, 0.9]) south.glass(u - 0.3, u + 0.3, 0.35, 0.7, 0.012, 2)
  roof(model, [-20, -11, 20, 9.5], [1.06, 1.06, 1.16, 1.16], SAND, SHEET_LIGHT, PAINT.white)
  // The roof over the cars.
  roof(model, [-20, -25, 19, -9], [0.82, 0.82, 0.9, 0.9], color('#6c6660'), BLACK, BLACK)
  for (let x = -19; x <= 18; x += 12.3) model.post(x * PX, -24 * PX, 0, 0.82, 0.05, BLACK)
  // Two water tanks on a steel frame.
  const [x, z] = [3, 12]
  for (const dx of [-3, 3]) for (const dz of [-1.8, 1.8]) model.post((x + dx) * PX, (z + dz) * PX, 0, 1.75, 0.035, SHEET)
  for (const y of [0.7, 1.3]) for (const dz of [-1.8, 1.8]) model.beam(V((x - 3) * PX, y, (z + dz) * PX), V((x + 3) * PX, y, (z + dz) * PX), 0.025, 0.025, SHEET)
  box(model, [x - 4, z - 2.8, x + 4, z + 2.8], 1.72, 1.77, SHEET)
  rail(model, V((x - 4) * PX, 1.77, (z - 2.8) * PX), V((x + 4) * PX, 1.77, (z - 2.8) * PX), 0.2, SHEET)
  rail(model, V((x - 4) * PX, 1.77, (z + 2.8) * PX), V((x + 4) * PX, 1.77, (z + 2.8) * PX), 0.2, SHEET)
  for (const dx of [-1.9, 1.9]) {
    model.column((x + dx) * PX, z * PX, 1.77, 2.2, 0.17, TANK)
    model.level(ring((x + dx) * PX, z * PX, 0.17, 12), 2.2, 'above', TANK)
  }
}

/** Mindspace: a wall of sand colour under a deep white band. */
const mindspace: Build = (model, site) => {
  const { west, north, east, south } = sidesOf(model, site, 1270)
  const TOP = 1.1
  for (const side of [west, north, east, south]) {
    side.panel(-side.half, side.half, 0, TOP, 0, color('#cdb893'))
    side.block(-side.half, side.half, TOP - 0.42, TOP - 0.1, 0, 0.12, PAINT.white)
  }
  for (const u of [-2.2, -0.4, 1.4]) west.glass(u - 0.38, u + 0.38, 0.05, 0.6, 0.015, 3)
  north.glass(-0.8, 0.8, 0.05, 0.6, 0.015, 4)
  for (const u of [-2, -0.7, 0.7, 2]) east.glass(u - 0.35, u + 0.35, 0.2, 0.6, 0.015, 2)
  for (const u of [-1.3, 0.5, 2.3]) west.block(u - 0.03, u + 0.03, 0, TOP - 0.4, 0, 0.1, ORANGE)
  roof(model, [-14, -31, 14, 31], [1.24, 1.12, 1.12, 1.24], SAND, SHEET_LIGHT, PAINT.white)
  for (let z = -24; z <= 26; z += 10) model.beam(V(-1.4, 1.25, z * PX), V(1.4, 1.13, z * PX), 0.02, 0.03, SAND_EDGE)
}

/** Two sheds side by side, one roof a little higher than the other. */
const sheds: Build = (model, site) => {
  for (const side of Object.values(sidesOf(model, site, 1280))) {
    side.panel(-side.half, side.half, 0, 0.86, 0, SHEET_LIGHT)
    for (let u = -side.half + 0.3; u < side.half; u += 0.6) side.block(u - 0.02, u + 0.02, 0, 0.86, 0, 0.025, SHEET)
  }
  roof(model, [-27, -20, 2, 20], [0.94, 1.16, 1.16, 0.94], SHEET_LIGHT.clone().multiplyScalar(0.92), SHEET)
  roof(model, [1, -16, 27, 20], [1.04, 0.88, 0.88, 1.04], SHEET, BLACK)
}

/** A small shop of dark glass, with an awning of corrugated sheet on both long sides and a green roof. */
const kiosk = (wide: boolean): Build => (model, site) => {
  const { corners } = site
  const [x0, z0, x1, z1] = [corners[1][0], corners[1][1], corners[2][0], corners[0][1]]
  for (const side of Object.values(sidesOf(model, site, 1290 + site.plot.centre[0]))) {
    side.panel(-side.half, side.half, 0, 0.84, 0, BLACK)
    side.glass(-side.half + 0.06, side.half - 0.06, 0.1, 0.74, 0.012, Math.max(2, Math.round(side.half * 2.4)), 1)
    side.block(-side.half, side.half, 0, 0.08, 0, 0.03, TAUPE)
  }
  const eave = 0.3
  sheet(model, [V(x0 - 0.12, 0.9, z0 - 0.1), V(x1 + 0.12, 0.98, z0 - 0.1), V(x1 + 0.12, 0.98, z1 + 0.1), V(x0 - 0.12, 0.9, z1 + 0.1)], GREEN, SAND_EDGE, BLACK, 0.1)
  sheet(model, [V(x0, 0.8, z0), V(x0 - eave - 0.1, 0.72, z0), V(x0 - eave - 0.1, 0.72, z1), V(x0, 0.8, z1)], SHEET_LIGHT, BLACK)
  sheet(model, [V(x1, 0.82, z0), V(x1 + eave + 0.1, 0.74, z0), V(x1 + eave + 0.1, 0.74, z1), V(x1, 0.82, z1)], SHEET_LIGHT, BLACK)
  for (const z of [z0 + 0.05, z1 - 0.05]) for (const [x, y] of [[x0 - eave - 0.05, 0.7], [x1 + eave + 0.05, 0.72]]) model.post(x, z, 0, y, 0.04, BLACK)
  // Benches along the front.
  if (wide) for (const z of [-1.2, 0, 1.2]) model.slab([[x1 + 0.12, z - 0.35], [x1 + 0.26, z - 0.35], [x1 + 0.26, z + 0.35], [x1 + 0.12, z + 0.35]], 0.12, 0.17, ORANGE)
}

/** The white hall with a blue roof beside it, and the big wheel of blue steel that shades the yard. */
const blue: Build = (model, site) => {
  for (const side of Object.values(sidesOf(model, site, 1330))) {
    side.panel(-side.half, side.half, 0, 1.2, 0, SAND_EDGE)
    side.block(-side.half, side.half, 0, 0.16, 0, 0.03, TAUPE)
    for (let u = -side.half + 0.7; u < side.half - 0.4; u += 1.3) side.glass(u - 0.35, u + 0.35, 0.36, 0.86, 0.012, 3)
  }
  roof(model, [-16, -14, 2, 11], [1.3, 1.42, 1.42, 1.3], SAND, SAND_EDGE)
  roof(model, [1, -22, 26, 11], [1.38, 1.22, 1.22, 1.38], BLUE_ROOF, STEEL_BLUE)
  roof(model, [-16, -22, 1, -14], [1.18, 1.18, 1.24, 1.24], SHEET, BLACK)
  const [x, z, radius, y] = [26 * PX, -17 * PX, 1.62, 1.55]
  const sides = 20
  for (const r of [radius, radius * 0.66, radius * 0.33]) {
    const round = ring(x, z, r, sides)
    // It rises to the middle, like an umbrella.
    const high = y + (1 - r / radius) * 0.34
    round.forEach(([ax, az], i) => {
      const [bx, bz] = round[(i + 1) % sides]
      model.beam(V(ax, high, az), V(bx, high, bz), 0.04, 0.04, STEEL_BLUE)
    })
  }
  for (const [px, pz] of ring(x, z, radius, sides)) model.beam(V(px, y, pz), V(x, y + 0.34, z), 0.03, 0.03, STEEL_BLUE)
  model.column(x, z, 0, y + 0.36, 0.07, STEEL_BLUE)
  for (const [px, pz] of ring(x, z, radius * 0.98, 5, 0.3)) model.post(px, pz, 0, y, 0.05, STEEL_BLUE)
}

/** The store south of that: white walls with a brown foot under grey sheet, and a flat roof in three parts. */
const store: Build = (model, site) => {
  for (let i = 0; i < site.corners.length; i++) {
    const side = site.side(model, i, 1340 + i)
    side.panel(-side.half, side.half, 0, 0.72, 0, PAINT.white)
    side.block(-side.half, side.half, 0, 0.12, 0, 0.03, color('#8d6455'))
    side.panel(-side.half, side.half, 0.72, 1.22, 0, SHEET_LIGHT.clone().multiplyScalar(0.88))
    for (let u = -side.half + 0.5; u < side.half; u += 1.05) side.block(u - 0.03, u + 0.03, 0, 1.2, 0, 0.04, BLACK)
    if (side.half > 2) for (const u of [-1.2, 1.2]) side.glass(u - 0.3, u + 0.3, 0.25, 0.62, 0.014, 2)
  }
  // From above: the low wing in two parts, and the taller hall with a white rim.
  roof(model, [-53.5, -5.5, -29, 14.5], [1.3, 1.3, 1.24, 1.24], SAND, SAND_EDGE)
  roof(model, [-28.5, -5.5, 4, 14.5], [1.34, 1.34, 1.28, 1.28], SAND, SAND_EDGE)
  box(model, [2, -28.5, 45.5, 14.5], 1.2, 1.5, SAND_EDGE)
  box(model, [3.5, -27, 44, 13], 1.4, 1.52, SAND)
  for (let x = 12; x < 44; x += 8) model.beam(V(x * PX, 1.53, -27 * PX), V(x * PX, 1.53, 13 * PX), 0.02, 0.03, SAND_EDGE)
}

/** A long shed under a roof with a ridge. */
const longShed = (tiles: THREE.Color, high: number): Build => (model, site) => {
  const { west, north, east, south } = sidesOf(model, site, 1350)
  for (const side of [west, east, north, south]) side.panel(-side.half, side.half, 0, high, 0, SHEET_LIGHT)
  for (const side of [west, east]) for (let u = -side.half; u <= side.half + 0.01; u += side.half / 4) side.block(u - 0.03, u + 0.03, 0, high, 0, 0.05, SHEET)
  const [hx, hz] = [north.half + 0.18, west.half + 0.15]
  const ridge = high + hx * 0.36
  for (const s of [-1, 1]) {
    sheet(model, [V(0, ridge, -hz), V(s * hx, high, -hz), V(s * hx, high, hz), V(0, ridge, hz)], tiles, tiles.clone().multiplyScalar(0.8), SHEET)
    model.flat([V(-north.half, high, s * west.half), V(north.half, high, s * west.half), V(0, ridge - 0.05, s * west.half)], V(0, 0, s), SHEET_LIGHT)
  }
}

/** Two shipping containers, side by side. */
const containers: Build = (model) => {
  for (const [x0, x1, paint] of [[-7.6, -0.6, '#8fa0b4'], [0.4, 7.4, '#a3b0bf']] as const) {
    const tone = color(paint)
    box(model, [x0, -14, x1, 14], 0.04, 0.68, tone)
    for (let z = -13; z <= 13; z += 2) {
      box(model, [x0 - 0.35, z - 0.5, x1 + 0.35, z + 0.5], 0.08, 0.64, tone.clone().multiplyScalar(0.9))
      model.beam(V(x0 * PX, 0.69, z * PX), V(x1 * PX, 0.69, z * PX), 0.05, 0.03, tone.clone().multiplyScalar(1.08))
    }
  }
}

/** A spot on the map as one of a plot, in world units, for what stands in the grounds and belongs to no building. */
function onto(plot: Plot, [x, y]: MapPoint): Point {
  const [dx, dy] = [(x - plot.centre[0]) * PX, (y - plot.centre[1]) * PX]
  const a = THREE.MathUtils.degToRad(plot.turn)
  return [dx * Math.cos(a) + dy * Math.sin(a), dy * Math.cos(a) - dx * Math.sin(a)]
}

/** Where the two big names stand: by the lake, and towards the highway. */
const LAKE_NAME: MapPoint = [1226, -26]
const ROAD_NAME: MapPoint = [1134, -191]
/** The walk out to the wooden platform on the lake, and the platform. */
export const LAKE_DECKS: MapPoint[][] = [
  [[1230, 0], [1230, 4], [1249, 6], [1249, 2]],
  [[1247, -6], [1262, -4], [1259, 14], [1244, 12]],
]
/** The hut with a roof of leaves by the car park, and that platform. */
const grounds: Build = (model) => {
  const [hx, hz] = onto(V_LUMDEE, [1064, -6])
  for (const dx of [-0.36, 0.36]) for (const dz of [-0.3, 0.3]) model.post(hx + dx, hz + dz, 0, 0.62, 0.045, PLANK)
  model.slab([[hx - 0.4, hz - 0.34], [hx + 0.4, hz - 0.34], [hx + 0.4, hz + 0.34], [hx - 0.4, hz + 0.34]], 0.14, 0.2, PLANK)
  for (const s of [-1, 1]) {
    sheet(model, [V(hx - 0.34, 0.92, hz), V(hx + 0.34, 0.92, hz), V(hx + 0.6, 0.56, hz + s * 0.52), V(hx - 0.6, 0.56, hz + s * 0.52)], THATCH, THATCH.clone().multiplyScalar(0.8))
    model.flat([V(hx + s * 0.34, 0.92, hz), V(hx + s * 0.6, 0.56, hz - 0.52), V(hx + s * 0.6, 0.56, hz + 0.52)], V(s, 0.7, 0), THATCH)
  }
  // The platform, on piles, with a walk out to it and a small roof.
  const lake = (p: MapPoint, y: number) => {
    const [x, z] = onto(V_LUMDEE, p)
    return V(x, y, z)
  }
  const deck = (corners: MapPoint[]) => {
    sheet(model, corners.map((p) => lake(p, 0.17)), PLANK, WOOD, WOOD)
    for (const p of corners) model.post(lake(p, 0).x, lake(p, 0).z, -0.3, 0.3, 0.07, WOOD)
  }
  for (const corners of LAKE_DECKS) deck(corners)
  sheet(model, [lake([1248, -4], 0.82), lake([1261, -2], 0.82), lake([1259, 7], 0.72), lake([1246, 5], 0.72)], SAND_EDGE, SHEET)
  for (const p of [[1249, -3], [1260, -1], [1258, 6], [1247, 4]] as MapPoint[]) model.post(lake(p, 0).x, lake(p, 0).z, 0.17, 0.78, 0.04, SAND_EDGE)
}

/** A foot for each of the two names in big blue letters, with a ball beside it. */
const names: Build = (model) => {
  for (const [place, turn, end] of [[LAKE_NAME, -72, -1], [ROAD_NAME, 24, 1]] as const) {
    const [x, z] = onto(V_MINDSPACE, place)
    const a = THREE.MathUtils.degToRad(turn - V_MINDSPACE.turn)
    const at = (u: number, y: number) => V(x + Math.cos(a) * u, y, z + Math.sin(a) * u)
    model.beam(at(-1.75, 0.1), at(1.75, 0.1), 0.2, 0.2, PAINT.coping)
    for (const u of [-1.5, -0.5, 0.5, 1.5]) model.beam(at(u, 0.2), at(u, 0.42), 0.04, 0.04, SHEET, V(0, 0, 1))
    model.beam(at(-1.7, 0.4), at(1.7, 0.4), 0.05, 0.05, SHEET)
    // The ball, in rings, left of the name for whoever stands before it.
    const ball = at(2.05 * end, 0)
    const [r, rings] = [0.27, 8]
    const level = (i: number): [number, number] => [Math.max(0.004, Math.sin((i / rings) * Math.PI) * r), 0.44 - Math.cos((i / rings) * Math.PI) * r]
    for (let i = 0; i < rings; i++) drum(model, ball.x, ball.z, level(i), level(i + 1), i === 4 ? PAINT.white : LETTERS, 14)
  }
}

const PARTS: Part[] = [
  { plot: V_ROW, top: 3.8, build: row },
  { plot: V_LUMDEE, top: 2.2, build: (...all) => [lumdee, grounds].forEach((build) => build(...all)) },
  { plot: V_SHABU, top: 2.4, build: shabu },
  { plot: V_PAVILION, top: 2.6, build: bridge },
  { plot: V_SOUTH, top: 1.35, build: southern },
  { plot: V_KUMA, top: 1.3, build: kuma },
  { plot: V_MINDSPACE, top: 1.4, build: (...all) => [mindspace, names].forEach((build) => build(...all)) },
  { plot: V_SHEDS, top: 1.3, build: sheds },
  ...V_KIOSKS.map((plot, i): Part => ({ plot, top: 1.1, build: kiosk(i === 1) })),
  { plot: V_BLUE, top: 1.6, build: blue },
  { plot: V_STORE, top: 1.7, build: store },
  { plot: V_YARD[0], top: 1.4, build: longShed(NAVY_ROOF, 0.95) },
  { plot: V_YARD[1], top: 1.5, build: longShed(SHEET, 1.05) },
  { plot: V_YARD[2], top: 0.8, build: containers },
]

/** One model for each building, by footprint. */
export const V_COMMUNITY_MODELS = PARTS.map(({ plot, top, build }) => ({
  footprint: plot.footprint,
  create: (_tiles: THREE.Color, id: number) => {
    const site = new Site(plot)
    const model = new Model(id)
    model.face(plot.turn)
    build(model, site, id)
    return site.finish(model, [], _tiles, id)
  },
  top: (_at: MapPoint) => top,
}))

/** A sign on a plot: where it is, and the way it looks, in line with the walls. */
const sign = (plot: Plot, [x, y, z]: [number, number, number], [ox, oz]: Point, rest: Pick<Sign, 'wide' | 'high' | 'ink' | 'lines' | 'glow'>): Sign => {
  const site = new Site(plot)
  return { at: site.point(x * PX, y, z * PX), turn: site.facing(ox, oz), ...rest }
}

/** One of the big names, from both sides. */
function bigName([x, y]: MapPoint, turn: number): Sign[] {
  const plot: Plot = { footprint: '', centre: [x, y], turn, walls: [0, 0, 1, 1], doors: [] }
  return [1, -1].map((way) => sign(plot, [0, 0.62, 0.2 * way], [0, way], { wide: 3.5, high: 0.5, ink: '#1f86c9', glow: 0.25, lines: [{ text: 'V COMMUNITY', size: 0.98, y: 0.54 }] }))
}

export const V_COMMUNITY_SIGNS: Sign[] = [
  sign(V_LUMDEE, [-32.05, 1.62, -6.5], [-1, 0], { wide: 1.1, high: 0.4, ink: '#a3232b', glow: 0.1, lines: [{ text: 'ลำดี ตี๋ขัวแดง', size: 0.42, y: 0.36 }, { text: 'LUMDEE TE KHUADANG', size: 0.2, y: 0.76 }] }),
  sign(V_MINDSPACE, [-13.3, 0.85, -6], [-1, 0], { wide: 1.9, high: 0.3, ink: '#3a3d42', lines: [{ text: 'mindspace', size: 0.85, y: 0.5 }] }),
  sign(V_SOUTH, [-8, 1.12, -31.75], [0, -1], { wide: 0.5, high: 0.5, ink: '#c8323a', lines: [{ text: 'C', size: 0.95, y: 0.54 }] }),
  ...bigName(LAKE_NAME, -72),
  ...bigName(ROAD_NAME, 24),
]
