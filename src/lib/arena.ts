import * as THREE from 'three'
import { ARENA, ARENA_OUTLINE } from '../data/campus'
import { PAINT, Side, Site, type Point, type Sign } from './facade'
import { Model, UP, V } from './model'
import { SURFACE } from './roofGeometry'

/*
 * Saithantham Arena. What it is made of and how it looks is after pictures of it on Google Maps, which were looked at
 * for reference only: the west front with the name, the south and east sides, and the roof with its solar panels from
 * above. The north side is a guess.
 *
 * x runs to the east and z to the south. The outline is in reference pixels from `ARENA.centre`, and everything else in
 * world units.
 */

const PX = 0.1
/** Height of the roof along its outer edge, where it meets the raised middle, and of that middle. */
const EDGE = 2.65
const JOIN = 3.25
const RAISED = 3.55
const RIDGE = 4.3
/** How deep the boards along the eaves hang, and so how high the columns reach. */
const DEEP = 0.75
const UNDER = EDGE - DEEP
const FLOOR = 0.1
/** How high the walls under the roof go before the dark glass above them. */
const WALL = 1.15

const BEIGE = new THREE.Color('#bdb69f')
const SAGE = new THREE.Color('#b4bba3')
const MAROON = new THREE.Color('#9c3d4d')
const SOFFIT = new THREE.Color('#5a524a')
const STEEL = new THREE.Color('#5e5450')
const DARK = new THREE.Color('#2b2a2c')
/** A solar panel: blue glass in a silver frame, with silver strips across it. */
export const GLASS = [new THREE.Color('#1f4f8f'), new THREE.Color('#27619f')]
export const SILVER = new THREE.Color('#ccd6e0')
const BOARD = new THREE.Color('#9a6346')
const CONCRETE = new THREE.Color('#aaa69e')
const BANNER = new THREE.Color('#d6e4ee')

const SITE = new Site(ARENA)
export const arenaTop = () => RIDGE + 0.2

export const ARENA_SIGNS: Sign[] = [
  {
    at: SITE.point(-11.49, 0.33, -3.3),
    wide: 1.5,
    high: 0.52,
    turn: SITE.facing(-1, 0),
    glow: 0.35,
    ink: '#f4f4ee',
    lines: [
      { text: 'อาคาร', size: 0.38, y: 0.28 },
      { text: 'สายธารธรรม', size: 0.4, y: 0.73 },
    ],
  },
  {
    at: SITE.point(0, 1.69, 7.63),
    wide: 3.9,
    high: 0.3,
    turn: SITE.facing(0, 1),
    glow: 0.4,
    ink: '#1f5f9e',
    lines: [{ text: 'PAYAP UNIVERSITY', size: 0.82, y: 0.52 }],
  },
  {
    at: SITE.point(0, 0.72, 7.66),
    wide: 1.2,
    high: 0.4,
    turn: SITE.facing(0, 1),
    glow: 0.3,
    ink: '#1f4f86',
    seal: true,
    lines: [
      { text: 'PAYAP', size: 0.5, y: 0.36, x: 0.36 },
      { text: 'UNIVERSITY', size: 0.22, y: 0.76, x: 0.36 },
    ],
  },
]

/** The eight corners of the roof, clockwise as seen on the map. */
const EIGHT: Point[] = ARENA_OUTLINE.eight.map(([x, z]) => [x * PX, z * PX])
const shrunk = (by: number): Point[] => EIGHT.map(([x, z]) => [x * by, z * by])

const at = ([x, z]: Point, y: number) => V(x, y, z)

/** Height of a flat slope over any spot, from three of its corners. */
function slopeThrough(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
  const normal = b.clone().sub(a).cross(c.clone().sub(a))
  const height = (x: number, z: number) => a.y - (normal.x * (x - a.x) + normal.z * (z - a.z)) / normal.y
  const down = V(normal.x, 0, normal.z).multiplyScalar(Math.sign(normal.y)).normalize()
  return { height, down }
}

/**
 * One rectangle of solar panels on a slope, the largest that fits inside its edges with room to walk around it. Its rows
 * run across `facing`, which is down the slope unless another way is given.
 */
function panels(model: Model, corners: THREE.Vector3[], facing?: THREE.Vector3) {
  const { height, down: fall } = slopeThrough(corners[0], corners[1], corners[2])
  const down = facing ?? fall
  const across = V(-down.z, 0, down.x)
  const plan = corners.map((p) => [p.dot(across), p.dot(down)] as Point)
  const turns = Math.sign(plan.reduce((sum, [x, z], i) => sum + x * plan[(i + 1) % plan.length][1] - plan[(i + 1) % plan.length][0] * z, 0))
  const inside = (u: number, v: number) =>
    plan.every(([x, z], i) => {
      const [nx, nz] = plan[(i + 1) % plan.length]
      return (turns * ((nx - x) * (v - z) - (nz - z) * (u - x))) / Math.hypot(nx - x, nz - z) > 0.16
    })
  const [wide, long, gap] = [0.62, 0.5, 0.05]
  const span = (i: 0 | 1) => [Math.min(...plan.map((p) => p[i])), Math.max(...plan.map((p) => p[i]))]
  const [[u0, u1], [v0, v1]] = [span(0), span(1)]
  // Rows start at the foot of the slope, so that a narrowing one has its widest row.
  const foot = v1 - 0.17
  const [columns, rows] = [Math.floor((u1 - u0) / wide), Math.floor((foot - v0) / long)]
  const [left, top] = [(u0 + u1 - columns * wide) / 2, foot - rows * long]
  /** A piece of the slope, lifted a little off the tiles. */
  const sheet = (a: number, b: number, c: number, d: number, lift: number, color: THREE.Color) => {
    const corners: Point[] = [[a, b], [c, b], [c, d], [a, d]]
    const lifted = corners.map(([u, v]) => {
      const p = across.clone().multiplyScalar(u).addScaledVector(down, v)
      return p.setY(height(p.x, p.z) + lift)
    })
    model.flat(lifted, UP, color)
  }
  const fits = (i: number, j: number) => {
    const [a, b] = [left + i * wide, top + j * long]
    return inside(a, b) && inside(a + wide, b) && inside(a + wide, b + long) && inside(a, b + long)
  }
  const free = Array.from({ length: columns }, (_, i) => Array.from({ length: rows }, (_, j) => fits(i, j)))
  let best = { i: 0, j: 0, across: 0, down: 0 }
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      let deep = rows - j
      for (let k = i; k < columns && deep > 0; k++) {
        let n = 0
        while (n < deep && free[k][j + n]) n++
        deep = n
        const found = { i, j, across: k - i + 1, down: deep }
        if (found.across * found.down > best.across * best.down) best = found
      }
    }
  }
  // Too few make no array.
  if (best.across * best.down < 4) return
  for (let i = best.i; i < best.i + best.across; i++) {
    for (let j = best.j; j < best.j + best.down; j++) {
      const [a, b] = [left + i * wide, top + j * long]
      const [c, d] = [a + wide, b + long]
      // Frames of neighbours meet, so an array reads as one silver grid with no tiles between its panels.
      sheet(a, b, c, d, 0.04, SILVER)
      const middle = (a + c) / 2
      const glass = GLASS[(i + j) % 2]
      sheet(a + gap, b + gap, middle - 0.012, d, 0.055, glass)
      sheet(middle + 0.012, b + gap, c, d, 0.055, glass)
    }
  }
}

/** One slope of the roof: tiles with panels on them, and a dark underside. */
function slope(model: Model, corners: THREE.Vector3[], tiles: THREE.Color, facing?: THREE.Vector3) {
  const { down } = slopeThrough(corners[0], corners[1], corners[2])
  model.flat(corners, UP, tiles, model.tiles(down.x, down.z))
  model.flat(corners.map((p) => p.clone().add(V(0, -0.08, 0))), V(0, -1, 0), SOFFIT)
  panels(model, corners, facing)
}

/** The deep corrugated boards under an edge of the roof. They lean in towards their foot. */
function fascia(model: Model, from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color, deep = DEEP) {
  const along = V(to.x - from.x, 0, to.z - from.z)
  const length = along.length()
  along.normalize()
  let out = V(-along.z, 0, along.x)
  // Every edge given here goes around with the building on its right.
  if (out.dot(V(from.x + to.x, 0, from.z + to.z)) < 0) out = out.negate()
  const lean = out.clone().multiplyScalar(-0.14).setY(-deep)
  const [low, end] = [from.clone().add(lean), to.clone().add(lean)]
  model.flat([from, to, end, low], out, color)
  model.flat([from, to, end, low], out.clone().negate(), SOFFIT)
  const ribs = Math.round(length / 0.34)
  const rib = color.clone().multiplyScalar(0.86)
  for (let i = 1; i < ribs; i++) {
    const top = from.clone().lerp(to, i / ribs).addScaledVector(out, 0.008)
    const half = along.clone().multiplyScalar(0.025)
    const foot = top.clone().add(lean)
    model.flat([top.clone().sub(half), top.clone().add(half), foot.clone().add(half), foot.clone().sub(half)], out, rib)
  }
  model.beam(from, to, 0.11, 0.09, color.clone().multiplyScalar(0.78))
}

/** The roof: eight slopes up to a raised middle with a gable over it, which catches the air through its sides. */
function roof(model: Model, tiles: THREE.Color) {
  const [hx, hz] = [ARENA_OUTLINE.middle[0] * PX, ARENA_OUTLINE.middle[1] * PX]
  const [nw, ne, se, sw] = ([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]] as Point[]).map((p) => at(p, JOIN))
  const e = EIGHT.map((p) => at(p, EDGE))
  const faces = [
    [e[0], e[1], ne, nw],
    [e[1], e[2], ne],
    [e[2], e[3], se, ne],
    [e[3], e[4], se],
    [e[4], e[5], sw, se],
    [e[5], e[6], sw],
    [e[6], e[7], nw, sw],
    [e[7], e[0], nw],
  ]
  for (const face of faces) slope(model, face, tiles)
  e.forEach((from, i) => fascia(model, from, e[(i + 1) % e.length], BEIGE))
  // Ribs of tiles where two slopes meet.
  const ribs = tiles.clone().multiplyScalar(1.1)
  for (const [from, to] of [[e[0], nw], [e[1], ne], [e[2], ne], [e[3], se], [e[4], se], [e[5], sw], [e[6], sw], [e[7], nw]]) {
    model.beam(from.clone().add(V(0, 0.04, 0)), to.clone().add(V(0, 0.04, 0)), 0.14, 0.08, ribs)
  }

  // The sides of the raised middle.
  const corners: Point[] = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % 4]
    const out: Point = [[0, -1], [1, 0], [0, 1], [-1, 0]][i] as Point
    const side = new Side(model, from, to, out, 401)
    side.panel(-side.half, side.half, JOIN, RAISED, 0, DARK)
    const bays = Math.round(side.half * 2)
    for (let k = 0; k <= bays; k++) {
      const u = -side.half + (k * side.half * 2) / bays
      side.panel(u - 0.03, u + 0.03, JOIN, RAISED, 0.012, PAINT.shade)
    }
  })

  const [over, end] = [hx + 0.3, hz + 0.2]
  const eavesAt = (x: number, z: number) => V(x, RAISED, z)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const [near, far] = [0.06 * t, end * t]
      slope(model, [eavesAt(s * over, near), eavesAt(s * over, far), V(0, RIDGE, far), V(0, RIDGE, near)], tiles)
    }
    // The pale line across the middle.
    model.beam(V(s * over, RAISED + 0.04, 0), V(0, RIDGE + 0.04, 0), 0.12, 0.05, PAINT.shade)
    model.beam(V(s * over, RAISED - 0.08, -end), V(s * over, RAISED - 0.08, end), 0.08, 0.16, MAROON)
  }
  model.beam(V(0, RIDGE + 0.04, -end), V(0, RIDGE + 0.04, end), 0.18, 0.09, ribs)
  for (const s of [-1, 1]) {
    const z = s * hz
    model.flat([V(-hx, RAISED, z), V(hx, RAISED, z), V(0, RIDGE - 0.06, z)], V(0, 0, s), MAROON)
    for (const x of [-over, over]) model.beam(V(x, RAISED - 0.02, s * end), V(0, RIDGE - 0.02, s * end), 0.08, 0.18, MAROON, V(0, 0, 1))
  }
}

/** A wall under the roof, from one corner to the next of an outline that goes around clockwise. */
function sideOf(model: Model, outline: Point[], i: number, seed: number) {
  const [from, to] = [outline[i], outline[(i + 1) % outline.length]]
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
  const length = Math.hypot(dx, dz)
  return new Side(model, from, to, [dz / length, -dx / length], seed)
}

/** Brick in white frames, a row of windows, and dark glass above up to the roof. */
function brick(side: Side, door = false) {
  const { half } = side
  const count = Math.max(2, Math.round((half * 2) / 1.15))
  const width = (half * 2) / count
  side.panel(-half, half, 0, WALL, 0, PAINT.brick)
  side.block(-half, half, 0, 0.16, 0, 0.04, PAINT.white)
  side.block(-half, half, WALL - 0.2, WALL, 0, 0.06, PAINT.white)
  side.panel(-half, half, WALL, UNDER, -0.12, DARK)
  side.level(-half, half, WALL, -0.12, 0, 'above', PAINT.white)
  for (let i = 0; i < count; i++) {
    const u = -half + (i + 0.5) * width
    if (door && Math.abs(u) < width * 0.8) side.glass(u - width * 0.42, u + width * 0.42, FLOOR, WALL - 0.22, 0.014, 3)
    else if (i % 3 !== 2) side.glass(u - width * 0.34, u + width * 0.34, 0.42, 0.86, 0.014, 3)
  }
  for (let i = 0; i <= count; i++) side.panel(-half + i * width - 0.028, -half + i * width + 0.028, 0.16, WALL - 0.2, 0.024, PAINT.white)
}

/** An open side, where the steel of the stands shows. */
function stands(side: Side) {
  const { half, model } = side
  const count = Math.max(2, Math.round((half * 2) / 0.7))
  side.panel(-half, half, 0, UNDER, -0.9, DARK)
  const beam = (u0: number, y0: number, u1: number, y1: number, d: number, thick = 0.05, color = STEEL) =>
    model.beam(side.at(u0, y0, d), side.at(u1, y1, d), thick, thick, color)
  for (let i = 0; i <= count; i++) {
    const u = -half + (i * half * 2) / count
    model.beam(side.at(u, FLOOR, 0), side.at(u, 1.45, 0), 0.05, 0.05, STEEL, side.at(1, 0, 0).sub(side.at(0, 0, 0)))
    if (i < count && i % 3 === 1) beam(u, FLOOR, u + (half * 2) / count, 0.95, -0.02, 0.04)
  }
  for (const y of [0.55, 0.95, 1.45]) beam(-half, y, half, y, 0)
  // Rows of seats that step up from the back.
  for (const [y, d] of [[0.5, -0.65], [0.85, -0.4], [1.2, -0.15]]) beam(-half + 0.1, y, half - 0.1, y, d, 0.11, PAINT.timber)
}

/** The closed south side: brown boards over white ones in a grid, with the name of the university above. */
function south(side: Side) {
  const { half } = side
  const [split, top] = [0.6, 1.5]
  side.panel(-half, half, 0, split, 0, PAINT.white)
  side.panel(-half, half, split, top, 0, BOARD)
  side.panel(-half, half, top, UNDER, -0.12, DARK)
  const count = Math.round((half * 2) / 0.62)
  for (let i = 0; i <= count; i++) {
    const u = -half + (i * half * 2) / count
    side.panel(u - 0.018, u + 0.018, 0, top, 0.014, PAINT.coping)
  }
  for (const y of [0.3, split, 0.9, 1.2, top]) side.panel(-half, half, y - 0.018, y + 0.018, 0.016, PAINT.coping)
  side.block(-2, 2, 1.54, 1.84, -0.02, 0.04, BANNER)
  side.block(-0.65, 0.65, 0.5, 0.94, 0, 0.07, PAINT.white)
}

/** The walls, the dark ceiling over them, and the round columns that hold the roof. */
function body(model: Model) {
  const floor = shrunk(0.98)
  model.slab(floor, -0.05, FLOOR, CONCRETE)

  const walls = shrunk(0.86)
  // North, then around: north-east, east, south-east, south, south-west, west, north-west.
  for (const i of [0, 1, 5, 7]) brick(sideOf(model, walls, i, 410 + i))
  brick(sideOf(model, walls, 6, 416), true)
  stands(sideOf(model, walls, 2, 412))
  stands(sideOf(model, walls, 3, 413))
  south(sideOf(model, walls, 4, 414))

  const ring = shrunk(0.95)
  ring.forEach((from, i) => {
    const to = ring[(i + 1) % ring.length]
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) > 8
    model.column(from[0], from[1], 0, UNDER + 0.1, 0.19, PAINT.white)
    // The east side stays open in the middle, where its ramp comes up.
    if (long && from[0] + to[0] < 0) model.column((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0, UNDER + 0.1, 0.19, PAINT.white)
    // The trusses that reach in from the columns.
    model.beam(V(from[0], UNDER + 0.06, from[1]), V(from[0] * 0.55, UNDER + 0.3, from[1] * 0.55), 0.07, 0.12, STEEL)
    model.beam(V(from[0], UNDER + 0.04, from[1]), V(to[0], UNDER + 0.04, to[1]), 0.07, 0.09, STEEL)
  })
}

/** The entrance in the west: a folded roof that comes to a point, a red one beside it, and the stone with the name. */
function porch(model: Model, tiles: THREE.Color) {
  model.slab([[-11.9, -4.5], [-6.6, -4.5], [-6.6, 4.3], [-11.9, 4.3]], -0.05, 0.045, CONCRETE)

  const back = -7.6
  const ridge = [V(back, 2.75, -1.4), V(-11.6, 3.2, -1.4)]
  const north = [V(back, 2.55, -4.6), V(-9.8, 2.8, -4.6)]
  const south = [V(back, 2.55, 0.9), V(-10.2, 2.84, 0.9)]
  // The folds slope aslant, so their panels are squared up with the building.
  const west = V(-1, 0, 0)
  slope(model, [ridge[0], ridge[1], north[1], north[0]], tiles, west)
  slope(model, [south[0], south[1], ridge[1], ridge[0]], tiles, west)
  fascia(model, north[0], north[1], SAGE, 0.75)
  fascia(model, north[1], ridge[1], SAGE, 0.85)
  fascia(model, ridge[1], south[1], SAGE, 0.85)

  const red = [V(back, 2.55, 0.9), V(-10, 2.82, 0.9), V(-10, 2.82, 4.5), V(back, 2.55, 4.5)]
  slope(model, red, tiles)
  fascia(model, red[1], red[2], MAROON, 0.8)
  fascia(model, red[2], red[3], MAROON, 0.8)

  for (const [x, z, high] of [[-9.3, -4.2, 2.1], [-10.7, -1.4, 2.4], [-9.5, 0.7, 2.05], [-9.4, 4.2, 2.05], [-8, -2.9, 2], [-8, 2.5, 1.95]]) {
    model.column(x, z, 0, high, 0.19, PAINT.white)
  }
  // The name on grey stone, between two posts.
  model.slab([[-11.46, -4.2], [-11.18, -4.2], [-11.18, -2.4], [-11.46, -2.4]], 0, 0.62, PAINT.coping)
  for (const z of [-4.25, -2.35]) model.post(-11.32, z, 0, 0.56, 0.22, CONCRETE)
  // White kerbs along the road.
  for (const [z0, z1] of [[-4.5, -1.8], [1.8, 4.3]]) model.beam(V(-11.9, 0.06, z0), V(-11.9, 0.06, z1), 0.12, 0.1, PAINT.white)
}

/** A way up between two white walls, from the lawn to a side. */
function ramp(model: Model, from: Point, to: Point, half: number) {
  const along = V(to[0] - from[0], 0, to[1] - from[1]).normalize()
  const across = V(-along.z, 0, along.x).multiplyScalar(half)
  const [foot, head] = [at(from, 0.015), at(to, FLOOR + 0.01)]
  model.flat([foot.clone().add(across), head.clone().add(across), head.clone().sub(across), foot.clone().sub(across)], UP, PAINT.paving, [SURFACE.plain, 0, 0])
  for (const s of [-1, 1]) {
    const edge = across.clone().multiplyScalar(s * 1.08)
    model.beam(foot.clone().add(edge).setY(0.06), head.clone().add(edge).setY(0.2), 0.1, 0.16, PAINT.white)
  }
}

/** The ramps on the south and east sides, with the white gate at the top of the eastern one. */
function ways(model: Model) {
  ramp(model, [-0.2, 11.2], [-0.2, 7.65], 0.72)
  ramp(model, [10.4, 0], [6.9, 0], 0.6)
  for (let k = 0; k <= 6; k++) model.post(7.02, -0.72 + k * 0.24, FLOOR, 0.82, k % 3 === 0 ? 0.06 : 0.03, PAINT.shade)
  for (const y of [0.2, 0.5, 0.8]) model.beam(V(7.02, y, -0.72), V(7.02, y, 0.72), 0.035, 0.04, PAINT.shade)
}

/** The whole building. `id` is what the shader highlights it by. */
export function createArena(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(ARENA.turn)
  body(model)
  roof(model, tiles)
  porch(model, tiles)
  ways(model)
  return SITE.finish(model, [], tiles, id)
}
