import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { bar, block, merged, tinted, type Point3 } from './parts'
import { DESK, DESK_TOP, FOOTPRINTS, LAMP, ROOM, WINDOWS } from './roomLight'
import { mulberry32 } from './space'

/*
 * The study at home that the desk stands in. One set of shapes with their colours baked in, so all of it is one draw
 * call. The floor's boards are drawn by the material.
 */

const PAINT = {
  // The sky behind the campus, for whoever walks around in it.
  wall: '#98d3f6',
  ceiling: '#f5f3ec',
  trim: '#f7f1e4',
  oak: '#a8713f',
  walnut: '#6f4527',
  brass: '#c79a4a',
  linen: '#efe3cc',
  curtain: '#f2dcae',
  sofa: '#5f8580',
  rugEdge: '#a5563c',
  rugField: '#dccaa8',
  rugInner: '#7f9a92',
  rugLine: '#4d7672',
  leaf: '#4f8546',
  leafDark: '#37683a',
  clay: '#b9683f',
}

type Part = THREE.BufferGeometry

/** A soft-edged block, by its middle. */
const soft = ([x, y, z]: Point3, [w, h, d]: Point3, color: string, round = 6) =>
  tinted(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2, h / 2, d / 2)).translate(x, y, z), color)

/**
 * Things on a wall are made as seen from inside the room, facing it: x along the wall, y up, and z out from it.
 * On the north wall x runs east, on the east wall it runs south, on the south wall west, and on the west wall north.
 */
const WALLS = {
  north: { turn: 0, at: [0, -ROOM.z], half: ROOM.x },
  east: { turn: -Math.PI / 2, at: [ROOM.x, 0], half: ROOM.z },
  south: { turn: Math.PI, at: [0, ROOM.z], half: ROOM.x },
  west: { turn: Math.PI / 2, at: [-ROOM.x, 0], half: ROOM.z },
} as const
type Wall = keyof typeof WALLS

const hung = (wall: Wall, parts: Part[]) =>
  parts.map((part) => part.rotateY(WALLS[wall].turn).translate(WALLS[wall].at[0], 0, WALLS[wall].at[1]))

/** A piece of wall, seen from inside only, so that it never hides the room. */
const plaster = (left: number, right: number, bottom: number, top: number, color = PAINT.wall) =>
  tinted(new THREE.PlaneGeometry(right - left, top - bottom).translate((left + right) / 2, (bottom + top) / 2, 0), color)

/** The board along the foot of a wall, and the moulding under the ceiling. */
const trims = (half: number) => [
  block([0, ROOM.floor, 5], [half * 2, 38, 10], PAINT.trim),
  block([0, ROOM.ceiling - 26, 9], [half * 2, 26, 18], PAINT.trim),
]

/** A curtain that hangs in folds. */
function curtain(left: number, right: number, seed: number) {
  const width = right - left
  const [top, bottom] = [WINDOWS.top + 58, ROOM.floor + 16]
  const cloth = new THREE.PlaneGeometry(width, top - bottom, 44, 6).translate((left + right) / 2, (top + bottom) / 2, 34)
  const position = cloth.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const down = (top - position.getY(i)) / (top - bottom)
    position.setZ(i, 34 + Math.sin((x - left) * 0.19 + seed) * (6 + down * 9) + Math.sin(x * 0.07 + seed * 2) * 4)
  }
  cloth.computeVertexNormals()
  return tinted(cloth, PAINT.curtain)
}

function windowIn(wall: 'north' | 'east') {
  const { from, to } = WINDOWS[wall]
  const { bottom, top, columns, rows } = WINDOWS
  const { half } = WALLS[wall]
  const [middle, width, height] = [(from + to) / 2, to - from, top - bottom]
  const parts = [
    plaster(-half, from, ROOM.floor, ROOM.ceiling),
    plaster(to, half, ROOM.floor, ROOM.ceiling),
    plaster(from, to, ROOM.floor, bottom),
    plaster(from, to, top, ROOM.ceiling),
    // The frame, deep enough to show the wall's thickness.
    block([from + 9, bottom, -16], [18, height, 56], PAINT.trim),
    block([to - 9, bottom, -16], [18, height, 56], PAINT.trim),
    block([middle, top - 18, -16], [width, 18, 56], PAINT.trim),
    block([middle, bottom, -16], [width, 18, 56], PAINT.trim),
    soft([middle, bottom - 3, 24], [width + 60, 12, 76], PAINT.trim, 4),
    bar([from - 170, top + 62, 38], [to + 170, top + 62, 38], 6, PAINT.brass, 8),
    curtain(from - 150, from + 14, 1),
    curtain(to - 14, to + 150, 4),
  ]
  for (let i = 1; i < columns; i++) parts.push(block([from + (width * i) / columns, bottom, -14], [i * 2 === columns ? 20 : 11, height, 22], PAINT.trim))
  for (let i = 1; i < rows; i++) parts.push(block([middle, bottom + (height * i) / rows - 5, -14], [width, 11, 22], PAINT.trim))
  return parts
}

/** A framed picture: hills under a sky, or a plain shape. */
function picture(x: number, y: number, w: number, h: number, [sky, far, near, dot]: string[]) {
  return [
    soft([x, y, 6], [w, h, 12], PAINT.walnut, 3),
    block([x, y - h / 2 + 9, 12.5], [w - 18, h - 18, 1], '#f5efe2'),
    block([x, y - h / 2 + 20, 13.3], [w - 40, h - 40, 1], sky),
    block([x, y - h / 2 + 20, 14], [w - 40, (h - 40) * 0.46, 1], far),
    block([x, y - h / 2 + 20, 14.7], [w - 40, (h - 40) * 0.24, 1], near),
    tinted(new THREE.CircleGeometry(Math.min(w, h) * 0.09, 20).translate(x + w * 0.16, y + h * 0.18, 15.2), dot),
  ]
}

/** Leaves on bent stems, out of a pot. */
function plant([x, y, z]: Point3, size: number, leaves: number, seed: number) {
  const random = mulberry32(seed)
  const pot = tinted(new THREE.CylinderGeometry(size * 0.23, size * 0.17, size * 0.36, 18).translate(x, y + size * 0.18, z), PAINT.clay)
  const soil = tinted(new THREE.CylinderGeometry(size * 0.2, size * 0.2, size * 0.02, 18).translate(x, y + size * 0.355, z), '#4a3325')
  const parts = [pot, soil]
  for (let i = 0; i < leaves; i++) {
    const turn = i * 2.4 + random() * 0.5
    const rise = 0.35 + (i / leaves) * 0.62
    const out = (1.05 - rise) * 0.62 + 0.1
    const tip: Point3 = [x + Math.sin(turn) * size * out, y + size * (0.36 + rise * 0.72), z + Math.cos(turn) * size * out]
    parts.push(bar([x, y + size * 0.34, z], tip, size * 0.008, PAINT.leafDark, 5))
    const leaf = new THREE.SphereGeometry(1, 10, 6)
      .scale(size * 0.12, size * 0.014, size * (0.2 + random() * 0.05))
      .translate(0, 0, size * 0.13)
      .rotateX(0.5 - rise * 0.9)
      .rotateY(turn)
      .translate(...tip)
    parts.push(tinted(leaf, i % 3 ? PAINT.leaf : PAINT.leafDark))
  }
  return parts
}

const SPINES = ['#b4533c', '#d79a4c', '#3f6f73', '#e4d6b6', '#6b7f4f', '#2f4858', '#a9718a', '#8c5a3a', '#c9b27c', '#54786f']

function bookshelf() {
  const [x, z, halfW, halfD] = FOOTPRINTS.shelf
  const [width, depth, height, boards] = [halfW * 2, halfD * 2, 760, 5]
  const back = z - halfD
  const random = mulberry32(77)
  const parts = [
    block([x - halfW + 7, ROOM.floor, z], [14, height, depth], PAINT.oak),
    block([x + halfW - 7, ROOM.floor, z], [14, height, depth], PAINT.oak),
    block([x, ROOM.floor, back + 3], [width, height, 6], PAINT.walnut),
  ]
  const gap = (height - 34) / boards
  for (let i = 0; i <= boards; i++) parts.push(block([x, ROOM.floor + 20 + gap * i, z], [width, 14, depth], PAINT.oak))
  for (let i = 0; i < boards; i++) {
    const foot = ROOM.floor + 34 + gap * i
    let along = x - halfW + 20
    // Every shelf ends somewhere else, with room for a thing or two beside the books.
    const end = x + halfW - 26 - (i % 2 ? 130 : 40) * (0.6 + random() * 0.6)
    while (along < end) {
      const thick = 9 + random() * 15
      const tall = gap * (0.55 + random() * 0.28)
      parts.push(block([along + thick / 2, foot, z + 14 - random() * 10], [thick - 0.8, tall, 74 + random() * 12], SPINES[Math.floor(random() * SPINES.length)]))
      along += thick
    }
    if (i === 1) parts.push(...plant([x + halfW - 74, foot, z + 6], 104, 9, 5))
    if (i === 3) parts.push(tinted(new THREE.SphereGeometry(36, 20, 14).translate(x + halfW - 72, foot + 46, z), '#4f8b98'), block([x + halfW - 72, foot, z], [44, 12, 44], PAINT.walnut))
  }
  return parts
}

function sofa() {
  const [x, z, halfW, halfD] = FOOTPRINTS.sofa
  const seat = ROOM.floor + 128
  const parts = [
    soft([x, ROOM.floor + 72, z], [halfW * 2, 90, halfD * 2], PAINT.sofa, 16),
    soft([x - halfW + 32, ROOM.floor + 176, z], [64, 220, halfD * 2], PAINT.sofa, 24),
    soft([x, ROOM.floor + 112, z - halfD + 28], [halfW * 2, 170, 56], PAINT.sofa, 22),
    soft([x, ROOM.floor + 112, z + halfD - 28], [halfW * 2, 170, 56], PAINT.sofa, 22),
  ]
  for (const side of [-1, 1]) parts.push(soft([x + 26, seat, z + side * 136], [180, 46, 266], '#6b918b', 18))
  for (const [at, color, turn] of [[-196, '#d9a058', 0.25], [-120, '#eadfc6', -0.1], [200, '#b9583f', -0.25]] as const) {
    const cushion = new RoundedBoxGeometry(40, 118, 118, 3, 18).rotateZ(0.28).rotateY(turn).translate(x - 28, seat + 74, z + at)
    parts.push(tinted(cushion, color))
  }
  for (const dx of [-90, 90]) for (const dz of [-300, 300]) parts.push(block([x + dx, ROOM.floor, z + dz], [16, 30, 16], PAINT.walnut))
  return parts
}

/** Fronts with a knob each, for a cabinet that faces +z of its own. `faces` are x, y, width and height, by the middle. */
const fronts = (faces: number[][], z: number, color: string) =>
  faces.flatMap(([x, y, w, h]) => [
    soft([x, y, z], [w - 6, h - 6, 10], color, 3),
    tinted(new THREE.SphereGeometry(5.5, 12, 8).translate(x, y, z + 11), PAINT.brass),
  ])

function dresser() {
  const [x, z, halfW, halfD] = FOOTPRINTS.dresser
  const [width, depth, height] = [halfD * 2, halfW * 2, 250]
  const foot = ROOM.floor + 26
  const parts = [
    block([0, foot, 0], [width, height, depth], PAINT.walnut),
    soft([0, foot + height + 5, 2], [width + 18, 14, depth + 14], PAINT.oak, 4),
    ...fronts(
      [0, 1, 2].flatMap((row) => [-1, 1].map((side) => [(side * width) / 4, foot + 44 + row * 80, width / 2 - 8, 78])),
      depth / 2 + 3,
      PAINT.oak,
    ),
    ...[-1, 1].flatMap((side) => [-1, 1].map((front) => block([side * (width / 2 - 16), ROOM.floor, front * (depth / 2 - 16)], [14, 26, 14], PAINT.walnut))),
  ]
  const placed = parts.map((part) => part.rotateY(-Math.PI / 2).translate(x, 0, z))
  const top = foot + height + 12
  return [
    ...placed,
    ...plant([x, top, z - 170], 190, 14, 9),
    block([x + 6, top, z + 60], [96, 16, 130], SPINES[2]),
    block([x + 6, top + 16, z + 64], [84, 13, 118], SPINES[1]),
    tinted(new THREE.CylinderGeometry(20, 26, 74, 18).translate(x, top + 37, z + 186), '#eadfca'),
  ]
}

function wardrobe() {
  const [x, z, halfW, halfD] = FOOTPRINTS.wardrobe
  const [width, depth, height] = [halfW * 2, halfD * 2, 770]
  const foot = ROOM.floor + 20
  const parts = [
    block([0, ROOM.floor, 0], [width - 20, 20, depth - 20], PAINT.walnut),
    block([0, foot, 0], [width, height, depth], PAINT.walnut),
    soft([0, foot + height + 6, 3], [width + 20, 18, depth + 18], PAINT.oak, 4),
  ]
  for (const side of [-1, 1]) {
    parts.push(soft([(side * width) / 4, foot + 480, depth / 2 + 3], [width / 2 - 14, 560, 10], PAINT.oak, 3))
    parts.push(soft([(side * width) / 4, foot + 480, depth / 2 + 7], [width / 2 - 74, 490, 8], '#b98049', 3))
    parts.push(soft([side * 20, foot + 470, depth / 2 + 14], [7, 56, 9], PAINT.brass, 3))
  }
  parts.push(...fronts([-1, 1].map((side) => [(side * width) / 4, foot + 100, width / 2 - 8, 160]), depth / 2 + 3, PAINT.oak))
  return parts.map((part) => part.rotateY(Math.PI).translate(x, 0, z))
}

function door(x: number) {
  const [width, height] = [300, 740]
  return [
    block([x, ROOM.floor, 7], [width + 56, height + 28, 14], PAINT.trim),
    soft([x, ROOM.floor + height / 2, 14], [width, height, 14], '#8fa79b', 3),
    ...[0.27, 0.72].map((share) => soft([x, ROOM.floor + height * share, 20], [width - 84, height * 0.36, 8], '#9db4a8', 4)),
    tinted(new THREE.SphereGeometry(11, 16, 12).translate(x + width / 2 - 30, ROOM.floor + height * 0.47, 32), PAINT.brass),
  ]
}

function clock(x: number, y: number) {
  const disc = (radius: number, z: number, color: string) => tinted(new THREE.CylinderGeometry(radius, radius, 10, 36).rotateX(Math.PI / 2).translate(x, y, z), color)
  return [disc(70, 5, PAINT.walnut), disc(60, 8, '#f7f1e4'), bar([x, y, 15], [x + 24, y + 22, 15], 3, '#33302b'), bar([x, y, 15], [x - 10, y + 48, 15], 2.2, '#33302b')]
}

function floorLamp() {
  const [x, y, z] = LAMP
  return [
    tinted(new THREE.CylinderGeometry(44, 48, 9, 24).translate(x, ROOM.floor + 5, z), PAINT.brass),
    bar([x, ROOM.floor + 8, z], [x, y + 40, z], 4, PAINT.brass, 8),
    tinted(new THREE.CylinderGeometry(48, 74, 96, 28, 1, true).translate(x, y + 6, z), PAINT.linen),
    // The inside of the shade, for looking up into it.
    tinted(new THREE.CylinderGeometry(73, 47, 96, 28, 1, true).rotateX(Math.PI).scale(-1, 1, 1).translate(x, y + 6, z), PAINT.linen),
  ]
}

/** The rug under the desk, with a border and two lines. */
function rug() {
  const layers: [w: number, d: number, color: string][] = [
    [1560, 1180, PAINT.rugEdge],
    [1500, 1120, PAINT.rugField],
    [1440, 1060, PAINT.rugLine],
    [1424, 1044, PAINT.rugField],
    [1330, 950, PAINT.rugEdge],
    [1310, 930, PAINT.rugInner],
  ]
  return layers.map(([w, d, color], i) => block([0, ROOM.floor + 3 + i * 0.8, 0], [w, 1, d], color))
}

/** The chair, pushed in under the desk. */
function chair() {
  const [x, z] = [30, 352]
  const seat = ROOM.floor + 160
  const leg = (dx: number, dz: number, top: number) => bar([x + dx * 1.08, ROOM.floor + 4, z + dz * 1.08], [x + dx, top, z + dz], 6, PAINT.oak, 8)
  return [
    soft([x, seat, z], [166, 16, 158], PAINT.oak, 7),
    soft([x, seat + 13, z], [150, 20, 142], '#c96f4a', 9),
    leg(-70, -66, seat),
    leg(70, -66, seat),
    leg(-70, 70, seat + 128),
    leg(70, 70, seat + 128),
    soft([x, seat + 104, z + 70], [154, 46, 12], PAINT.oak, 6),
    soft([x, seat + 54, z + 70], [142, 18, 10], PAINT.oak, 5),
  ]
}

/** Drawers of the desk, as x, y, width and height, by the middle: a row under the top, and three on either side. */
const UNDER = DESK_TOP - DESK.thickness
const DRAWERS = [
  [-370, UNDER - 34, 180, 62],
  [-140, UNDER - 34, 276, 62],
  [140, UNDER - 34, 276, 62],
  [370, UNDER - 34, 180, 62],
  ...[-370, 370].flatMap((x) => [0, 1, 2].map((row) => [x, UNDER - 99 - row * 62, 180, 60])),
]
/** How far each front is from the desk's edge. */
const FRONT = DESK.depth / 2 - 22

function deskKnobs() {
  return DRAWERS.flatMap(([x, y, w]) =>
    (w > 200 ? [-62, 62] : [0]).flatMap((side) => [
      tinted(new THREE.CylinderGeometry(3, 3, 8, 10).rotateX(Math.PI / 2).translate(x + side, y, FRONT + 8), PAINT.brass),
      tinted(new THREE.SphereGeometry(7.5, 16, 10).scale(1, 1, 0.7).translate(x + side, y, FRONT + 14), PAINT.brass),
    ]),
  )
}

/** Everything around the desk, and its knobs. */
export function createRoomGeometry(): THREE.BufferGeometry {
  const flat = (y: number, up: boolean, color: string) =>
    tinted(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.z * 2).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0), color)
  return merged([
    flat(ROOM.floor, true, '#ffffff'),
    flat(ROOM.ceiling, false, PAINT.ceiling),
    ...hung('north', [
      ...windowIn('north'),
      ...trims(ROOM.x),
      ...picture(-400, 330, 130, 170, ['#bcd6d6', '#7fa08c', '#4f7a55', '#e6a95a']),
      ...picture(-400, 130, 130, 130, ['#f0dcb8', '#d08a5c', '#8c4c38', '#fff4dc']),
    ]),
    ...hung('east', [
      ...windowIn('east'),
      ...trims(ROOM.z),
      ...picture(400, 340, 210, 270, ['#f0d9b0', '#c97b52', '#5b3f3c', '#fff2d2']),
      ...picture(630, 330, 170, 210, ['#cfe0dc', '#5f8f94', '#2f5560', '#f4e7c8']),
    ]),
    ...hung('south', [plaster(-ROOM.x, ROOM.x, ROOM.floor, ROOM.ceiling), ...trims(ROOM.x), ...door(420), ...clock(40, 420)]),
    ...hung('west', [
      plaster(-ROOM.z, ROOM.z, ROOM.floor, ROOM.ceiling),
      ...trims(ROOM.z),
      ...picture(-290, 330, 190, 240, ['#dfe6cf', '#93ad78', '#55773f', '#e9b45f']),
      ...picture(-60, 330, 190, 240, ['#c4dbe6', '#6f9cb4', '#31566e', '#f6ecd0']),
      ...picture(170, 330, 190, 240, ['#f3dcc4', '#dd9a72', '#9a523c', '#fff3dc']),
    ]),
    ...bookshelf(),
    ...sofa(),
    ...dresser(),
    ...wardrobe(),
    ...floorLamp(),
    ...rug(),
    ...chair(),
    ...plant([960, ROOM.floor, -900], 430, 24, 31),
    ...deskKnobs(),
  ])
}

/** What is under the desk's top: two cabinets of drawers and a row between them. For the desk's own wood. */
export function createDeskBodyGeometry(): THREE.BufferGeometry {
  const [back, front] = [-DESK.depth / 2 + 26, FRONT - 6]
  const deep = front - back
  const middle = (front + back) / 2
  const [dark, plain, light] = ['#6e6660', '#c4bcb4', '#ffffff']
  const foot = UNDER - 262
  const parts = [
    // The carcass is darker, so that it shows as the gaps between the drawers.
    block([0, UNDER - 68, middle], [924, 68, deep], dark),
    ...[-370, 370].map((x) => block([x, UNDER - 255, middle], [184, 188, deep], dark)),
    ...[-465, -275, 275, 465].map((x) => block([x, UNDER - (Math.abs(x) > 400 ? 262 : 258), middle], [10, Math.abs(x) > 400 ? 262 : 190, deep + 6], plain)),
    ...[-370, 370].map((x) => block([x, foot, middle], [200, 10, deep + 6], plain)),
    // A panel closes the knee room at the back.
    block([0, UNDER - 210, back + 20], [560, 146, 10], plain),
    ...[-452, -288, 288, 452].flatMap((x) => [back + 14, front - 14].map((z) => tinted(new THREE.CylinderGeometry(11, 7, foot - ROOM.floor - 3, 12).translate(x, (foot + ROOM.floor + 3) / 2, z), plain))),
    ...DRAWERS.map(([x, y, w, h]) => soft([x, y, FRONT - 1], [w - 7, h - 7, 14], light, 3)),
  ]
  return merged(parts)
}
