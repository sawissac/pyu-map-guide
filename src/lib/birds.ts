import * as THREE from 'three'
import type { MapPoint } from '../data/types'
import { sampleGround } from './groundField'
import { bar, merged, tinted, type Point3 } from './parts'
import { mulberry32, toWorld } from './space'

/*
 * Birds that circle in small flocks, and others that stand about on the lawns. Three kinds, after pictures of 3D models:
 * a grey pigeon with a green and purple neck, a small grey bird with an orange head, and a red macaw. A bird faces the
 * positive x direction, with its middle at y = 0 and its feet at y = -STAND. In world units, before it is scaled.
 */

export const STAND = 0.22

export const BIRD_KINDS = [
  {
    id: 'pigeon',
    body: '#8d95a3', breast: '#727b8d', neck: '#6d5794', collar: '#4e8470', head: '#626d84', beak: '#3a3d44', legs: '#d8665c',
    cover: '#8d95a3', mid: '#b3bac5', flight: '#474d59', tail: '#7b8492', tip: '#3d424c', long: 0.46,
  },
  {
    id: 'sunbird',
    body: '#8f969e', breast: '#b9bec4', neck: '#e8891f', collar: '#f09a26', head: '#ee8c1c', beak: '#8b8f96', legs: '#8a6a55',
    cover: '#4c515b', mid: '#c4702c', flight: '#9d5028', tail: '#e29336', tip: '#c4702c', long: 0.47,
  },
  {
    id: 'macaw',
    body: '#d6302a', breast: '#e0453a', neck: '#d6302a', collar: '#d6302a', head: '#d6302a', beak: '#25272c', legs: '#3b3d42',
    cover: '#d6302a', mid: '#f1c231', flight: '#2551b4', tail: '#d6302a', tip: '#2551b4', long: 0.66,
  },
] as const

type BirdKind = (typeof BIRD_KINDS)[number]

const egg = (radius: number, stretch: Point3, at: Point3, color: string, tilt = 0, sides = 10) =>
  tinted(new THREE.SphereGeometry(radius, sides, Math.ceil(sides * 0.7)).scale(...stretch).rotateZ(tilt).translate(...at), color)

/** A flat feathery shape, lying level. Its outline is in x and z. */
const flat = (outline: [x: number, z: number][], y: number, color: string) => {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)))
  // Rolled thick enough to read as clay, not paper.
  const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 2 })
  return tinted(slab.translate(0, 0, -0.009).rotateX(Math.PI / 2).translate(0, y, 0), color)
}

/** The same on both sides of the middle, given one side from the root to the end. */
const fan = (side: [x: number, z: number][], y: number, color: string) =>
  flat([...side, ...side.map(([x, z]): [number, number] => [x, -z]).reverse()], y, color)

function leg(z: number, color: string) {
  const foot: Point3 = [0.02, -STAND + 0.01, z * 1.15]
  return [
    bar([0, -0.08, z], foot, 0.012, color),
    ...([[0.075, 0.032], [0.085, 0], [0.075, -0.032], [-0.045, 0]] as const).map(([x, aside]) =>
      bar(foot, [foot[0] + x, -STAND + 0.008, foot[2] + aside], 0.008, color, 4),
    ),
  ]
}

function body(kind: BirdKind) {
  const { long } = kind
  const macaw = kind.id === 'macaw'
  return [
    egg(0.13, [1.5, 1, 0.95], [-0.01, 0, 0], kind.body, 0.3),
    egg(0.112, [1.08, 1.05, 0.98], [0.075, -0.002, 0], kind.breast),
    egg(0.074, [1, 1.35, 1], [0.145, 0.08, 0], kind.neck, -0.35),
    egg(0.068, [1.02, 0.6, 1.04], [0.17, 0.115, 0], kind.collar, -0.35),
    egg(0.084, [1, 1, 0.96], [0.195, 0.17, 0], kind.head),
    ...[-1, 1].flatMap((side) => [
      // The macaw's bare white cheek, the others' orange eye ring.
      egg(macaw ? 0.048 : 0.024, [1, 1, 0.45], [0.228, 0.175, side * 0.062], macaw ? '#f3efe8' : '#e7962f'),
      egg(0.014, [1, 1, 0.8], [0.238, 0.188, side * (macaw ? 0.08 : 0.07)], '#15171b'),
      ...leg(side * 0.046, kind.legs),
    ]),
    tinted(
      new THREE.ConeGeometry(macaw ? 0.052 : 0.03, macaw ? 0.11 : 0.09, 8).rotateZ(-Math.PI / 2 - (macaw ? 0.6 : 0.15)).translate(0.3, macaw ? 0.14 : 0.155, 0),
      kind.beak,
    ),
    // The white swelling over a pigeon's beak.
    ...(kind.id === 'pigeon' ? [egg(0.022, [1.2, 0.8, 1.1], [0.272, 0.178, 0], '#eef0f2')] : []),
    fan([[-0.14, 0.04], [-long + 0.06, 0.135], [-long + 0.075, 0.085], [-long + 0.01, 0.06], [-long + 0.035, 0.022], [-long, 0]], -0.028, kind.tail),
    fan([[-long + 0.12, 0.075], [-long + 0.06, 0.11], [-long + 0.075, 0.075], [-long + 0.015, 0.055], [-long + 0.035, 0.022], [-long + 0.005, 0]], -0.023, kind.tip),
  ]
}

/** One seen from afar, a few pixels long: a body, a head and a tail. In the air it has wings as well, and on the ground it needs none. */
export const createBirdSpeck = (kind: BirdKind): THREE.BufferGeometry =>
  merged([
    egg(0.13, [1.7, 1, 0.95], [0.02, 0, 0], kind.body, 0.3, 5),
    egg(0.09, [1, 1.1, 1], [0.19, 0.15, 0], kind.head, 0, 4),
    tinted(new THREE.BoxGeometry(kind.long - 0.1, 0.02, 0.16).translate(-(kind.long + 0.1) / 2, -0.028, 0), kind.tail),
  ])

/** A wing to go with it. */
export const createWingSpeck = ({ mid, flight }: BirdKind): THREE.BufferGeometry =>
  merged([
    tinted(new THREE.PlaneGeometry(0.28, 0.32).rotateX(-Math.PI / 2).translate(-0.02, 0.04, 0.2), mid),
    tinted(new THREE.PlaneGeometry(0.2, 0.26).rotateX(-Math.PI / 2).translate(-0.03, 0.04, 0.48), flight),
  ])

/** A bird in the air, but for its wings. */
export const createBirdBody = (kind: BirdKind): THREE.BufferGeometry => merged(body(kind))

/** One spread wing, out to the positive z side from its root, with the long feathers apart. The other is its mirror image. */
export function createBirdWing({ cover, mid, flight, id }: BirdKind): THREE.BufferGeometry {
  return merged([
    flat(
      [[0.12, 0.04], [0.115, 0.21], [0.085, 0.37], [0.055, 0.62], [0.012, 0.45], [-0.035, 0.61], [-0.062, 0.43], [-0.125, 0.56], [-0.125, 0.39], [-0.2, 0.47], [-0.175, 0.32], [-0.245, 0.35], [-0.19, 0.23], [-0.225, 0.19], [-0.14, 0.04]],
      0.035,
      flight,
    ),
    flat([[0.125, 0.04], [0.115, 0.21], [0.075, 0.35], [-0.01, 0.31], [-0.055, 0.35], [-0.07, 0.27], [-0.13, 0.28], [-0.12, 0.21], [-0.165, 0.17], [-0.11, 0.04]], 0.04, mid),
    // A pigeon's two dark bars.
    ...(id === 'pigeon' ? [-0.075, -0.125].map((x) => flat([[x, 0.06], [x + 0.02, 0.27], [x - 0.008, 0.27], [x - 0.028, 0.06]], 0.043, flight)) : []),
    flat([[0.13, 0.04], [0.12, 0.17], [0.07, 0.21], [0.02, 0.17], [-0.03, 0.18], [-0.035, 0.04]], 0.047, cover),
  ])
}

/** A bird standing, with its wings folded along its sides. */
export function createStandingBird(kind: BirdKind): THREE.BufferGeometry {
  return merged([
    ...body(kind),
    ...[-1, 1].flatMap((side) => [
      egg(0.098, [1.55, 0.72, 0.3], [-0.035, 0.018, side * 0.11], kind.mid, 0.25),
      egg(0.07, [1.2, 0.85, 0.32], [0.035, 0.045, side * 0.118], kind.cover, 0.2),
      tinted(new THREE.ConeGeometry(0.036, 0.22, 6).scale(1, 1, 0.45).rotateZ(Math.PI / 2 + 0.22).translate(-0.2, -0.015, side * 0.098), kind.flight),
      ...(kind.id === 'pigeon'
        ? [-0.06, -0.11].map((x) => tinted(new THREE.BoxGeometry(0.018, 0.09, 0.012).rotateZ(0.55).translate(x, 0.012, side * 0.14), kind.flight))
        : []),
    ]),
  ])
}

/** Where the flocks circle: the middle on the map, how wide, and how high. */
const FLOCKS: [at: MapPoint, radius: number, height: number][] = [
  [[1430, 420], 11, 5.5],
  [[1340, 1060], 7, 6.5],
  [[570, 790], 6, 5],
  [[880, 1260], 7, 4.5],
  [[760, 640], 5, 7],
  [[815, 40], 6, 8],
]

export type Bird = {
  kind: number
  /** Its place among the birds of its kind. */
  slot: number
  x: number
  y: number
  z: number
  radius: number
  /** Angle it starts at, and how fast it goes round, both in radians. */
  start: number
  turn: number
  beat: number
}

export function createFlocks(): Bird[] {
  const random = mulberry32(204)
  const counts = BIRD_KINDS.map(() => 0)
  return FLOCKS.flatMap(([at, radius, height], flock) => {
    const [x, z] = toWorld(at)
    const kind = flock % BIRD_KINDS.length
    const way = flock % 2 ? 1 : -1
    const lead = random() * Math.PI * 2
    return Array.from({ length: 4 }, (_, i) => ({
      kind,
      slot: counts[kind]++,
      x,
      z,
      y: height + (random() - 0.5) * 0.8,
      radius: radius + (random() - 0.5) * 1.6,
      // Strung out behind the first one.
      start: lead - way * i * (1.4 / radius) + (random() - 0.5) * 0.08,
      turn: (way * 2.6) / radius,
      beat: random() * Math.PI * 2,
    }))
  })
}

/** Where birds stand about: a spot on the map, and which kind. */
const PERCHES: [at: MapPoint, kind: number][] = [
  [[735, 735], 0],
  [[990, 700], 0],
  [[1230, 830], 2],
  [[640, 930], 1],
  [[1080, 1010], 1],
  [[1420, 900], 0],
]

export type Perched = { kind: number; slot: number; x: number; z: number; turn: number; beat: number }

/** A few birds around each spot, on grass that is clear. */
export function createPerched(): Perched[] {
  const random = mulberry32(512)
  const counts = BIRD_KINDS.map(() => 0)
  return PERCHES.flatMap(([[x, y], kind]) => {
    const found: Perched[] = []
    for (let tries = 0; tries < 60 && found.length < 4; tries++) {
      const at: MapPoint = [x + (random() - 0.5) * 60, y + (random() - 0.5) * 60]
      const { road, water, building, paved } = sampleGround(...at)
      if (road < 0.6 || water < 0.8 || building < 1 || paved < 0.5) continue
      const [wx, wz] = toWorld(at)
      if (found.some((other) => Math.hypot(other.x - wx, other.z - wz) < 0.8)) continue
      found.push({ kind, slot: counts[kind]++, x: wx, z: wz, turn: random() * Math.PI * 2, beat: random() * Math.PI * 2 })
    }
    return found
  })
}

/** How large a bird is drawn on the wing, the flock's and the one that is flown alike. */
export const FLYING_SIZE = 0.45
