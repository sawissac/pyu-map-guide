import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { merged, tinted, type Point3 } from './parts'

/*
 * The cars: a saloon, a pickup, and the red songthaew that is Chiang Mai's shared taxi. Each faces the positive x
 * direction and stands on y = 0. In world units, before they are scaled down.
 */

export const CAR_KINDS = ['sedan', 'pickup', 'songthaew'] as const
export type CarKind = (typeof CAR_KINDS)[number]

/** A songthaew is red whatever paint the others get, so it takes none. */
export const carPaint = (kind: CarKind, paint: string) => (kind === 'songthaew' ? '#ffffff' : paint)

/** Which of them a share from 0 to 1 gets: half are saloons, and a songthaew is the rarest. */
export const carKind = (share: number): CarKind => (share < 0.5 ? 'sedan' : share < 0.82 ? 'pickup' : 'songthaew')

const PAINTED = '#ffffff'
const RED = '#c22f28'
const GLASS = '#2b414d'
const TYRE = '#1b1f22'
const HUB = '#c9ced1'
const TRIM = '#3a4044'
const HEADLIGHT = '#fff1bd'
const TAILLIGHT = '#c0392b'

/** A car has three models: one for close up, one with about half of the faces, and a few blocks for when it is only some pixels long. */
export type CarDetail = 'near' | 'far' | 'speck'
/** The one that is being made. */
let detail: CarDetail = 'near'

/** Small parts. Their edges are too short for rounding to be seen. */
const box = (size: Point3, at: Point3, color: string) => tinted(new THREE.BoxGeometry(...size).translate(...at), color)
/** Large parts, with their edges pressed round, like clay. */
const soft = (size: Point3, at: Point3, round: number, color: string) => tinted(new RoundedBoxGeometry(...size, 1, round).translate(...at), color)
/** The painted body, which gives a car its outline. */
const body = (size: Point3, at: Point3, round: number, color: string) => tinted(new RoundedBoxGeometry(...size, detail === 'near' ? 2 : 1, round).translate(...at), color)
/** A disc on an axle that runs across the car. */
const disc = (radius: number, thick: number, at: Point3, color: string, sides = 8) =>
  tinted(new THREE.CylinderGeometry(radius, radius, thick, sides).rotateX(Math.PI / 2).translate(...at), color)

/** Half of a tyre's outline: from the hub, over its round shoulders and tread, to the hub on the other side. */
const TYRE_EDGE = [[0.08, -0.056], [0.126, -0.068], [0.18, -0.042], [0.194, 0], [0.18, 0.042], [0.126, 0.068], [0.08, 0.056]].map(([r, y]) => new THREE.Vector2(r, y))

/** Fat rolled tyres that stand out from the body, with a bright hub each. */
const wheels = () =>
  [-0.48, 0.48].flatMap((x) =>
    [-1, 1].flatMap((side) => {
      const at: Point3 = [x, 0.19, side * 0.37]
      if (detail !== 'near') return [disc(0.194, 0.136, at, TYRE), disc(0.09, 0.15, at, HUB, 6)]
      return [tinted(new THREE.LatheGeometry(TYRE_EDGE, 14).rotateX(Math.PI / 2).translate(...at), TYRE), disc(0.09, 0.15, at, HUB, 10)]
    }),
  )

/** What all three have at both ends: bumpers, lamps and a grille. */
const ends = () => [
  box([0.07, 0.09, 0.72], [0.78, 0.3, 0], TRIM),
  box([0.07, 0.09, 0.72], [-0.78, 0.3, 0], TRIM),
  box([0.03, 0.08, 0.26], [0.775, 0.43, 0], TRIM),
  ...[-0.25, 0.25].flatMap((z) => [box([0.04, 0.09, 0.14], [0.775, 0.44, z], HEADLIGHT), box([0.04, 0.09, 0.12], [-0.775, 0.44, z], TAILLIGHT)]),
]

/** The glass house between `back` and `front`, under its roof, with posts at the corners and between the doors. */
function cabin(back: number, front: number, color: string) {
  const middle = (back + front) / 2
  const long = front - back
  return [
    // From afar the roof alone is round, as the posts hide the corners of the glass.
    detail === 'near' ? soft([long, 0.3, 0.64], [middle, 0.69, 0], 0.09, GLASS) : box([long - 0.05, 0.3, 0.62], [middle, 0.69, 0], GLASS),
    soft([long - 0.14, 0.09, 0.68], [middle - 0.02, 0.87, 0], 0.04, color),
    // Each runs through the glass, and shows on both sides.
    ...[back + 0.07, middle, front - 0.09].map((x) => box([0.05, 0.29, 0.669], [x, 0.69, 0], color)),
    // The mirrors.
    ...[-0.4, 0.4].map((z) => box([0.07, 0.08, 0.09], [front - 0.03, 0.62, z], TRIM)),
  ]
}

function sedan() {
  return [body([1.56, 0.3, 0.74], [0, 0.42, 0], 0.13, PAINTED), ...cabin(-0.46, 0.34, PAINTED)]
}

function pickup() {
  return [
    body([0.9, 0.32, 0.74], [0.33, 0.43, 0], 0.1, PAINTED),
    ...cabin(-0.1, 0.46, PAINTED),
    // The open bed behind: its floor, both sides and the tail board.
    box([0.66, 0.06, 0.72], [-0.44, 0.38, 0], TRIM),
    ...[-0.34, 0.34].map((z) => box([0.66, 0.26, 0.06], [-0.44, 0.47, z], PAINTED)),
    box([0.06, 0.26, 0.74], [-0.75, 0.47, 0], PAINTED),
  ]
}

function songthaew() {
  return [
    body([0.62, 0.32, 0.74], [0.47, 0.43, 0], 0.1, RED),
    ...cabin(0.1, 0.56, RED),
    // The back: benches inside, posts, a long roof with a rack, and the step behind.
    soft([0.94, 0.28, 0.74], [-0.3, 0.43, 0], 0.11, RED),
    ...[-0.24, 0.24].map((z) => box([0.82, 0.08, 0.14], [-0.3, 0.6, z], TRIM)),
    ...[-0.74, -0.31, 0.11].flatMap((x) => [-0.35, 0.35].map((z) => box([0.065, 0.42, 0.065], [x, 0.77, z], HUB))),
    ...[-0.35, 0.35].map((z) => box([0.9, 0.065, 0.055], [-0.31, 0.76, z], HUB)),
    soft([1.02, 0.09, 0.76], [-0.3, 1, 0], 0.04, RED),
    ...[-0.3, 0.3].map((z) => box([0.9, 0.055, 0.055], [-0.3, 1.09, z], HUB)),
    ...[-0.68, -0.3, 0.08].map((x) => box([0.055, 0.055, 0.62], [x, 1.09, 0], HUB)),
    box([0.16, 0.04, 0.62], [-0.88, 0.22, 0], TRIM),
  ]
}

const SHAPES = { sedan, pickup, songthaew }

/** What is dark under and around a car, its wheels and bumpers, in one block. Without it, a full car park would look brighter from afar. */
const under = () => box([1.6, 0.26, 0.76], [0, 0.15, 0], TRIM)

/** The same three as blocks, with no more than their paint and their windows. */
const SPECKS = {
  sedan: () => [under(), box([1.5, 0.28, 0.7], [0, 0.42, 0], PAINTED), box([0.8, 0.28, 0.64], [-0.06, 0.69, 0], GLASS), box([0.64, 0.09, 0.66], [-0.08, 0.87, 0], PAINTED)],
  pickup: () => [
    under(),
    box([0.86, 0.3, 0.7], [0.33, 0.43, 0], PAINTED),
    box([0.56, 0.28, 0.64], [0.18, 0.69, 0], GLASS),
    box([0.42, 0.09, 0.66], [0.16, 0.87, 0], PAINTED),
    box([0.66, 0.3, 0.72], [-0.44, 0.44, 0], PAINTED),
    box([0.58, 0.02, 0.6], [-0.44, 0.6, 0], TRIM),
  ],
  songthaew: () => [
    under(),
    box([1.52, 0.29, 0.72], [0, 0.43, 0], RED),
    box([0.46, 0.28, 0.64], [0.33, 0.69, 0], GLASS),
    box([0.94, 0.42, 0.6], [-0.3, 0.77, 0], TRIM),
    box([1, 0.09, 0.74], [-0.3, 1, 0], RED),
    // The rack on its roof.
    box([0.9, 0.055, 0.22], [-0.3, 1.09, 0], HUB),
    box([0.32, 0.09, 0.66], [0.31, 0.87, 0], RED),
  ],
}

/** Height of the picture, in world units, up to which the fine model shows. */
export const CAR_NEAR_UP_TO = 42
/** And up to which it is more than a few blocks. */
export const CAR_FAR_UP_TO = 125

export function createCarGeometry(kind: CarKind, wanted: CarDetail): THREE.BufferGeometry {
  detail = wanted
  return merged(detail === 'speck' ? SPECKS[kind]() : [...SHAPES[kind](), ...wheels(), ...ends()])
}
