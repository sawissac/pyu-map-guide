import * as THREE from 'three'
import { HANDHELD } from './frameRate'
import { sampleGround } from './groundField'
import { RIM, insideRim } from './rim'
import { WORLD_D, WORLD_W, mulberry32, toMap } from './space'

/*
 * Soft, round-leaved grass all over the lawn, as in a painted cartoon. It only grows around what the camera looks at,
 * and is sown square by square as the camera gets there.
 *
 * What is further off takes less work: the tufts there have fewer and simpler leaves, and only some of them are drawn,
 * a little larger, so that they still cover the ground.
 */

/** Side of a square that is sown at once, in world units. */
export const SQUARE = 8
/** Distance between two tufts, in world units. Close enough that their leaves overlap and no ground shows. */
const APART = HANDHELD ? 0.46 : 0.34
const PER_SIDE = Math.round(SQUARE / APART)
/** How far from the middle of the view grass grows, in world units: at least, and at most. */
const REACH = { least: HANDHELD ? 30 : 44, most: HANDHELD ? 108 : 80 }
/** The same where the picture is `height` world units high. Seen at a slant, it shows more ground than that. */
export const reachFor = (height: number) => THREE.MathUtils.clamp(height * 0.9, REACH.least, REACH.most)
/** Most tufts drawn at once. The nearest go first, and there are fewer than this in any view so far. */
export const MOST_TUFTS = 30_000

/** Grass is no higher than this, in world units. */
export const GRASS_HIGH = 0.4

/** Whether grass can grow at a spot of the world, this far from every road, pond and pavement. Below 0 it hangs over their edges. */
export function inGrass(x: number, z: number, from: number) {
  const { road, water, paved } = sampleGround(...toMap(x, z))
  return Math.min(road, water, paved) > from
}

export const TUFT_DETAILS = ['near', 'far', 'speck'] as const
export type TuftDetail = (typeof TUFT_DETAILS)[number]

/** Half the width of a leaf from its foot to its tip, as height along it and width. The end of a near one is half a circle. */
const LEAF: Record<TuftDetail, [number, number][]> = {
  near: [[0, 0.055], [0.45, 0.105], [0.76, 0.095], [0.93, 0.06], [1, 0]],
  far: [[0, 0.075], [0.65, 0.12], [1, 0.05]],
  // As much green as the one before, in half the faces.
  speck: [[0, 0.1], [1, 0.09]],
}
const LEAVES: Record<TuftDetail, number> = { near: 7, far: 5, speck: 5 }

/** How a square is drawn: with which tufts, and how many quarters of them. */
export type Level = { detail: TuftDetail; quarters: 1 | 2 | 3 | 4 }

/** Levels by the height of the picture where the square is, in world units, up to which each is good enough. */
const LEVELS: (Level & { upTo: number })[] = [
  { upTo: 12, detail: 'near', quarters: 4 },
  { upTo: 20, detail: 'far', quarters: 4 },
  { upTo: 30, detail: 'far', quarters: 3 },
  // A phone shows grass from further up, where a tuft is only a few pixels wide.
  { upTo: HANDHELD ? 70 : 110, detail: 'far', quarters: 2 },
  { upTo: Infinity, detail: HANDHELD ? 'speck' : 'far', quarters: 1 },
]

/** The lightest level that looks the same as all of it, where the picture is `height` world units high. */
export const levelFor = (height: number): Level => LEVELS.find(({ upTo }) => height < upTo) ?? LEVELS[LEVELS.length - 1]

/** A tuft of leaves that spread to all sides, so it looks as round from above as from the side. */
export function createTuft(detail: TuftDetail): THREE.BufferGeometry {
  const [shape, leaves] = [LEAF[detail], LEAVES[detail]]
  const random = mulberry32(4107)
  const position: number[] = []
  const along: number[] = []
  const index: number[] = []
  for (let leaf = 0; leaf < leaves; leaf++) {
    // One stands up in the middle.
    const middle = leaf === 0
    const turn = (leaf / (leaves - 1)) * Math.PI * 2 + (random() - 0.5) * 0.5
    const [out, side] = [new THREE.Vector2(Math.cos(turn), Math.sin(turn)), new THREE.Vector2(-Math.sin(turn), Math.cos(turn))]
    const reach = middle ? 0.05 : 0.22 + random() * 0.1
    const height = middle ? 0.36 : 0.2 + random() * 0.12
    const first = position.length / 3
    for (const [t, width] of shape) {
      // It leans further out towards the tip.
      const far = 0.03 + reach * t ** 1.4
      for (const edge of width === 0 ? [0] : [-1, 1]) {
        position.push(out.x * far + side.x * width * edge, height * t - 0.02, out.y * far + side.y * width * edge)
        along.push(0, t)
      }
    }
    for (let corner = first; corner + 2 < position.length / 3; corner += 2) {
      index.push(corner, corner + 1, corner + 2)
      if (corner + 3 < position.length / 3) index.push(corner + 1, corner + 3, corner + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(along, 2))
  geometry.setIndex(index)
  return geometry
}

/**
 * The tufts of a square: `spots` holds x, z, turn and size of each, `open` how much light a wall leaves it, and `inner`
 * how far it is from any edge, from 0 to 1. They come in four quarters, each spread evenly over the square, so the first
 * few can stand in for all. `ends` says where each quarter ends.
 */
export type Sown = { spots: Float32Array; open: Float32Array; inner: Float32Array; ends: number[] }

/** The first tuft of each quarter in every two by two: across from each other first, so half of them still are even. */
const QUARTERS = [[0, 0], [1, 1], [1, 0], [0, 1]]
/** How small a tuft is at an edge. */
const EDGE_SIZE = 0.75

/** Side of the texels that paving is marked in, in world units. */
const TEXEL = 0.15
const COLS = Math.ceil(WORLD_W / TEXEL)
const ROWS = Math.ceil(WORLD_D / TEXEL)
/** What stands lower than this is in the way of the grass. Eaves and balconies are not. */
const LOW = 0.45
/** Room a tuft needs beside it. Its leaves reach further, so they hang over the edge a little. */
const BESIDE = 0.1
/** What stands up from the ground by this much, such as a kerb, gets more room, or the leaves over it would look like bites out of it. */
const RAISED = 0.09
const BESIDE_RAISED = 0.3
/** The eight ways around a tuft. */
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)])
/** Room it needs to the edge of the map, so that no leaf reaches over the rim, which stays smooth all along. */
const FROM_EDGE = RIM + 0.25
/** 1 where something lies in the way of the grass, and 2 where that is raised. */
const taken = new Uint8Array(COLS * ROWS)
const texelAt = (x: number, z: number) => Math.floor((z + WORLD_D / 2) / TEXEL) * COLS + Math.floor((x + WORLD_W / 2) / TEXEL)

/** Keeps the grass off whatever a mesh has close to the ground, such as paving, steps, kerbs and walls. Every three corners are a face. */
export function keepGrassOff(geometry: THREE.BufferGeometry) {
  const at = geometry.getAttribute('position').array
  for (let i = 0; i < at.length; i += 9) {
    if (Math.min(at[i + 1], at[i + 4], at[i + 7]) > LOW) continue
    const mark = Math.max(at[i + 1], at[i + 4], at[i + 7]) > RAISED ? 2 : 1
    const [ax, az, bx, bz, cx, cz] = [at[i], at[i + 2], at[i + 3], at[i + 5], at[i + 6], at[i + 8]]
    // Points all over the face, close enough together that no texel is missed.
    const steps = Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / TEXEL) || 1
    for (let u = 0; u <= steps; u++) {
      for (let v = 0; v <= steps - u; v++) {
        const [s, t] = [u / steps, v / steps]
        const texel = texelAt(ax + (bx - ax) * s + (cx - ax) * t, az + (bz - az) * s + (cz - az) * t)
        if (taken[texel] < mark) taken[texel] = mark
      }
    }
  }
}

/** How far a point is from anything in the way of the grass: 0 where it cannot grow, little at an edge, and 1 out on the lawn. */
function room(x: number, z: number, px: number, py: number) {
  const { road, water, building, paved } = sampleGround(px, py)
  const free = Math.min(road, water - 0.12, building - 0.05, paved - 0.2, insideRim(x, z) - FROM_EDGE)
  if (free <= 0) return 0
  if ([[0, 0], [BESIDE, 0], [-BESIDE, 0], [0, BESIDE], [0, -BESIDE]].some(([dx, dz]) => taken[texelAt(x + dx, z + dz)])) return 0
  if (AROUND.some(([dx, dz]) => taken[texelAt(x + dx * BESIDE_RAISED, z + dz * BESIDE_RAISED)] === 2)) return 0
  return Math.max(THREE.MathUtils.smoothstep(free, 0, 0.6), 0.001)
}

/** Sows the square with its corner at `col`, `row`, the same way each time. `clear` leaves out what stands in the way. */
export function sow(col: number, row: number, clear: (spot: { x: number; z: number }) => boolean): Sown {
  const random = mulberry32(col * 7919 + row * 104729 + 17)
  const spots: number[] = []
  const open: number[] = []
  const inner: number[] = []
  // Each stands near the middle of its own place, or some would bunch up and leave the ground bare elsewhere.
  const near = () => 0.15 + random() * 0.7
  const ends = QUARTERS.map(([left, top]) => {
    for (let i = left; i < PER_SIDE; i += 2) {
      for (let j = top; j < PER_SIDE; j += 2) {
        const x = (col + (i + near()) / PER_SIDE) * SQUARE
        const z = (row + (j + near()) / PER_SIDE) * SQUARE
        const [turn, size] = [random() * Math.PI * 2, 0.8 + random() * 0.5]
        if (Math.abs(x) > WORLD_W / 2 || Math.abs(z) > WORLD_D / 2) continue
        const [px, py] = toMap(x, z)
        const free = room(x, z, px, py)
        if (free === 0 || !clear({ x, z })) continue
        spots.push(x, z, turn, size * THREE.MathUtils.lerp(EDGE_SIZE, 1, free))
        inner.push(free)
        // As the ground is shaded beside a wall, see clayMaterial.ts.
        open.push(THREE.MathUtils.lerp(0.55, 1, THREE.MathUtils.smoothstep(sampleGround(px, py).building, -0.1, 1.7)))
      }
    }
    return open.length
  })
  return { spots: new Float32Array(spots), open: new Float32Array(open), inner: new Float32Array(inner), ends }
}
