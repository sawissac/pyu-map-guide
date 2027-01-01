import * as THREE from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ATM_BOONNAK, ATM_PTT, MAIN_GATE, STOP_BOONNAK, STOP_MAIN, WEST_GATE } from '../data/campus'
import type { Plot } from '../data/types'
import { PAINT, Site, type Sign } from './facade'
import { UP, V } from './model'
import { merged, tinted } from './parts'
import { SURFACE } from './roofGeometry'
import { toWorld } from './space'

/*
 * Small things by the roads: the two gates with their guard booths, the songthaew stops and the cash machines. The
 * booths are after Google Maps Street View, looked at for reference only. The stops are not on any map, so where they
 * stand is a guess.
 *
 * x runs along the road and positive z towards it, but for a turn. Positions are in reference pixels from the centre of
 * each plot, and heights in world units.
 */

const PX = 0.1
/** All of them are bigger than life, or they would be specks from the air. */
const BIG = 1.7
const DARK = new THREE.Color('#2b3136')
const METAL = new THREE.Color('#aebcc4')
const WOOD = new THREE.Color('#7a5a3c')
const RED = new THREE.Color('#c22f28')
const WHITE = new THREE.Color('#f4f1ea')
const STONE = new THREE.Color('#b9ad9a')

const at = (x: number, y: number, z: number) => V(x * PX, y, z * PX)

/** One thing being put together out of lumps of clay, about its own middle and before it is grown. */
class Lumps {
  readonly parts: THREE.BufferGeometry[] = []

  /** A block with soft edges over a rectangle in reference pixels, from `y0` to `y1`. */
  slab(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color: THREE.Color, soft = 0.045) {
    const [w, h, d] = [(x1 - x0) * PX, y1 - y0, (z1 - z0) * PX]
    const geometry = new RoundedBoxGeometry(w, h, d, 2, Math.min(soft, w / 2, h / 2, d / 2))
    this.parts.push(tinted(geometry.translate(((x0 + x1) / 2) * PX, (y0 + y1) / 2, ((z0 + z1) / 2) * PX), color))
  }

  /** A rolled sausage of clay from one point to another. */
  roll(from: THREE.Vector3, to: THREE.Vector3, radius: number, color: THREE.Color) {
    const along = to.clone().sub(from)
    const geometry = new THREE.CapsuleGeometry(radius, along.length(), 3, 10)
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()))
    const middle = from.clone().add(to).multiplyScalar(0.5)
    this.parts.push(tinted(geometry.translate(middle.x, middle.y, middle.z), color))
  }

  /** A solid with these corners, each rounded off, as if pressed by hand. */
  pressed(corners: THREE.Vector3[], soft: number, color: THREE.Color) {
    const ball = new THREE.IcosahedronGeometry(soft, 1).getAttribute('position')
    const points = corners.flatMap((corner) => Array.from({ length: ball.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(ball, i).add(corner)))
    this.parts.push(tinted(new ConvexGeometry(points), color))
  }
}

/** A roof of four slopes up to a point, over a square booth, with a rolled edge. */
function pyramid(lumps: Lumps, half: number, eaves: number, top: number, color: THREE.Color) {
  const corners = [at(-half, eaves, -half), at(half, eaves, -half), at(half, eaves, half), at(-half, eaves, half)]
  lumps.pressed([...corners, V(0, top, 0)], 0.08, color)
  corners.forEach((a, i) => lumps.roll(a, corners[(i + 1) % 4], 0.07, DARK))
}

/** A guard's booth: white, windows all round. */
function booth(lumps: Lumps) {
  lumps.slab(-6.5, -6.5, 6.5, 6.5, 0, 0.12, PAINT.paving)
  lumps.slab(-4.4, -4.4, 4.4, 4.4, 0.08, 0.44, WHITE, 0.09)
  lumps.slab(-3.7, -3.7, 3.7, 3.7, 0.38, 0.8, DARK)
  for (const x of [-3.8, 3.8]) for (const z of [-3.8, 3.8]) lumps.roll(at(x, 0.42, z), at(x, 0.8, z), 0.075, WHITE)
  lumps.slab(-4.6, -4.6, 4.6, 4.6, 0.76, 0.94, WHITE, 0.08)
}

/** The boom across the lane, raised, and the low wall with the name. */
function barrier(lumps: Lumps) {
  lumps.roll(at(9, 0.1, 9), at(9, 0.42, 9), 0.12, DARK)
  const [from, to] = [at(9, 0.46, 9), at(12, 1.75, 17)]
  for (let i = 0; i < 6; i++) lumps.roll(from.clone().lerp(to, i / 6 + 0.02), from.clone().lerp(to, (i + 1) / 6 - 0.02), 0.065, i % 2 ? RED : WHITE)
  lumps.slab(-24, -2, -9, 1, 0, 0.52, STONE, 0.09)
  lumps.slab(-24.8, -2.6, -8.2, 1.5, 0.47, 0.62, WHITE, 0.07)
}

function mainGate(lumps: Lumps) {
  booth(lumps)
  pyramid(lumps, 6.6, 0.96, 1.58, WHITE)
  barrier(lumps)
}

function westGate(lumps: Lumps) {
  booth(lumps)
  pyramid(lumps, 7, 0.96, 1.4, METAL)
  barrier(lumps)
}

/** A bench under a red roof. */
function stop(lumps: Lumps) {
  lumps.slab(-11.5, -5.5, 11.5, 5.5, 0, 0.11, PAINT.paving)
  // The roof falls towards the road, and the posts reach up into it.
  const roofAt = (z: number) => 0.95 - z * 0.017
  for (const x of [-9, 9]) for (const z of [-3, 3]) lumps.roll(at(x, 0.1, z), at(x, roofAt(z) - 0.02, z), 0.065, WOOD)
  const roof = new RoundedBoxGeometry(2.3, 0.14, 1.08, 2, 0.065).rotateX(Math.atan(0.17)).translate(0, roofAt(0) + 0.02, 0)
  lumps.parts.push(tinted(roof, RED))
  lumps.slab(-8.2, -3, 8.2, -0.8, 0.22, 0.33, WOOD)
  lumps.slab(-8.2, -3.8, 8.2, -2.7, 0.36, 0.6, WOOD)
  // The post with the board, by the road.
  lumps.roll(at(13, 0.04, 3), at(13, 0.8, 3), 0.06, DARK)
  lumps.slab(11.3, 2.5, 14.7, 3.5, 0.7, 1.1, RED, 0.06)
}

/** A cash machine in a little shelter of the bank's colour. */
function atm(lumps: Lumps, bank: THREE.Color) {
  lumps.slab(-5, -4, 5, 4, 0, 0.11, PAINT.paving)
  lumps.slab(-3.2, -2.2, 3.2, 1.1, 0.06, 0.9, bank, 0.1)
  lumps.slab(-2.1, 0.8, 2.1, 1.35, 0.46, 0.76, DARK)
  lumps.slab(-2.1, 0.8, 2.1, 2.1, 0.34, 0.45, METAL)
  lumps.slab(-4.2, -3.2, 4.2, 3.1, 0.95, 1.11, bank, 0.075)
  for (const x of [-3.7, 3.7]) lumps.roll(at(x, 0.1, -2.4), at(x, 0.96, -2.4), 0.055, WHITE)
}

const PLACES: { plot: Plot; height: number; build: (lumps: Lumps, color: THREE.Color) => void }[] = [
  { plot: MAIN_GATE, height: 1.75, build: mainGate },
  { plot: WEST_GATE, height: 1.55, build: westGate },
  { plot: STOP_MAIN, height: 1.2, build: stop },
  { plot: STOP_BOONNAK, height: 1.2, build: stop },
  { plot: ATM_BOONNAK, height: 1.2, build: atm },
  { plot: ATM_PTT, height: 1.2, build: atm },
]

/** One model for each, by footprint. The colour is the place's own, which the cash machines are painted in. */
export const AMENITY_MODELS = PLACES.map(({ plot, height, build }) => ({
  footprint: plot.footprint,
  top: () => height * BIG,
  create: (color: THREE.Color, id: number): THREE.BufferGeometry => {
    const lumps = new Lumps()
    build(lumps, color)
    const [x, z] = toWorld(plot.centre)
    const whole = merged(lumps.parts)
      .scale(BIG, BIG, BIG)
      .rotateY(-THREE.MathUtils.degToRad(plot.turn))
      .translate(x, 0, z)
    // What the buildings' material reads from every corner.
    const wall = new Float32Array(whole.getAttribute('position').count * 4)
    for (let i = 0; i < wall.length; i += 4) wall.set([SURFACE.plain, 0, 0, id], i)
    return whole.setAttribute('aWall', new THREE.BufferAttribute(wall, 4))
  },
}))

/** A sign on the side of a plot that faces the road. */
function sign(plot: Plot, x: number, y: number, z: number, wide: number, high: number, lines: Sign['lines'], ink = '#fdf8ee'): Sign {
  const site = new Site(plot)
  return { at: site.point(x * PX * BIG, y * BIG, z * PX * BIG), wide: wide * BIG, high: high * BIG, turn: site.facing(0, 1), ink, lines }
}

const gateName = (plot: Plot) =>
  sign(
    plot,
    -16.5,
    0.3,
    1.3,
    1.4,
    0.38,
    [
      { text: 'มหาวิทยาลัยพายัพ', size: 0.4, y: 0.3 },
      { text: 'PAYAP UNIVERSITY', size: 0.32, y: 0.76 },
    ],
    '#2b2a27',
  )

const stopName = (plot: Plot) => sign(plot, 13, 0.9, 3.6, 0.32, 0.32, [{ text: 'สองแถว', size: 0.27, y: 0.5 }])

const atmName = (plot: Plot) => sign(plot, 0, 1.03, 3.2, 0.7, 0.14, [{ text: 'ATM', size: 0.9, y: 0.5 }])

export const AMENITY_SIGNS: Sign[] = [
  gateName(MAIN_GATE),
  gateName(WEST_GATE),
  stopName(STOP_MAIN),
  stopName(STOP_BOONNAK),
  atmName(ATM_BOONNAK),
  atmName(ATM_PTT),
]
