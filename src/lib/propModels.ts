import * as THREE from 'three'
import { bush, flower, grassClump } from './bushModels'
import { board, crown, cutOut, join, lerp, limb, lobe, outwards, painted, type PropDetail, skin, smooth, solid, stone, TAU, type Tint, turned, V } from './clayShapes'

/* Things that stand about the campus, in world units. Each stands on y = 0, with its front to +z. */

export type PropKind = 'bench' | 'lamp' | 'signpost' | 'rock' | 'flowerbed' | 'fountain' | 'statue'
/** The glass of a lamp lights up at night, and water shines, so each is a mesh of its own. */
export type PropModel = { clay: THREE.BufferGeometry; glass?: THREE.BufferGeometry; water?: THREE.BufferGeometry }

const TIMBER = '#a3744f'
const TIMBER_PALE = '#b88a62'
const TIMBER_DARK = '#765340'
const IRON = '#46443f'
const STONE = '#bfb3a0'
const STONE_DARK = '#a49886'

function bench(detail: PropDetail): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const tilt = new THREE.Euler(-0.2, 0, 0)
  for (const [i, z] of [-0.13, 0, 0.13].entries()) parts.push(board([1.16, 0.05, 0.115], V(0, 0.31, z + 0.02), i % 2 ? TIMBER_PALE : TIMBER, detail))
  for (const [i, y] of [0.44, 0.58].entries()) parts.push(board([1.16, 0.11, 0.045], V(0, y, -0.17 - i * 0.03), i % 2 ? TIMBER_PALE : TIMBER, detail, tilt))
  for (const x of [-0.46, 0.46]) {
    parts.push(
      board([0.075, 0.3, 0.075], V(x, 0.14, 0.15), TIMBER_DARK, detail),
      board([0.075, 0.68, 0.075], V(x, 0.32, -0.2), TIMBER_DARK, detail, new THREE.Euler(-0.14, 0, 0)),
      board([0.07, 0.05, 0.42], V(x, 0.265, -0.01), TIMBER_DARK, detail),
      board([0.085, 0.045, 0.4], V(x, 0.49, 0.0), TIMBER_DARK, detail),
      board([0.06, 0.18, 0.06], V(x, 0.4, 0.16), TIMBER_DARK, detail),
    )
  }
  return join(parts)
}

function signpost(detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const arrow = (length: number, high: number): [number, number][] => [
    [-length * 0.42, -high / 2],
    [length * 0.4, -high / 2],
    [length * 0.58, 0],
    [length * 0.4, high / 2],
    [-length * 0.42, high / 2],
  ]
  const sign = (y: number, length: number, turn: number, color: Tint) => {
    const parts = [cutOut(arrow(length, 0.22), 0.06, color, detail)]
    // Two carved lines, where the names would be.
    if (near) for (const [line, wide] of [[0.04, 0.5], [-0.04, 0.34]]) parts.push(painted(new THREE.BoxGeometry(length * wide, 0.024, 0.012).translate(-0.02, line, 0.03), solid('#5a3620', 1)))
    return join(parts).translate(0.05, 0, 0.075).rotateY(turn).translate(0, y, 0)
  }
  return join([
    board([0.12, 1.24, 0.12], V(0, 0.59, 0), TIMBER_DARK, detail, new THREE.Euler(0, 0, 0.02)),
    board([0.17, 0.05, 0.17], V(-0.012, 1.22, 0), TIMBER, detail),
    sign(1.02, 0.8, 0.22, TIMBER_PALE),
    // Reads the right way round from the front, though it points left.
    near ? join([cutOut(arrow(0.72, 0.22).map(([x, y]): [number, number] => [-x, y]).reverse(), 0.06, TIMBER, detail), painted(new THREE.BoxGeometry(0.36, 0.024, 0.012).translate(0.02, 0.04, 0.03), solid('#4d2d1a', 1)), painted(new THREE.BoxGeometry(0.24, 0.024, 0.012).translate(0.02, -0.04, 0.03), solid('#4d2d1a', 1))]).translate(-0.05, 0, 0.075).rotateY(-0.2).translate(0, 0.73, 0) : sign(0.73, 0.72, Math.PI - 0.2, TIMBER),
    grassClump(detail, 0.42, 5).translate(0.13, 0, 0.1),
    ...(near ? [grassClump(detail, 0.34, 8).translate(-0.13, 0, 0.06)] : []),
  ])
}

function rock(detail: PropDetail): THREE.BufferGeometry {
  return join([
    stone(V(0, 0, 0), V(0.5, 0.44, 0.4), 3, detail, '#968e83'),
    stone(V(0.44, 0, 0.2), V(0.24, 0.2, 0.22), 21, detail, '#a69d8f'),
    ...(detail === 'near' ? [stone(V(-0.4, 0, 0.27), V(0.14, 0.11, 0.13), 27, detail, '#8c857b')] : []),
  ])
}

function flowerBed(detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const parts: THREE.BufferGeometry[] = []
  const staves = near ? 18 : 9
  for (let i = 0; i < staves; i++) {
    const a = (i / staves) * TAU
    const wide = (TAU * 0.62) / staves
    parts.push(
      board([wide * 0.98, 0.3 + (i % 3) * 0.012, 0.07], V(Math.sin(a) * 0.62, 0.14, Math.cos(a) * 0.62), [TIMBER, TIMBER_PALE, '#96694a'][i % 3], detail, new THREE.Euler(0, a, 0)),
    )
  }
  if (near) parts.push(painted(new THREE.TorusGeometry(0.66, 0.018, 5, 32).rotateX(Math.PI / 2).translate(0, 0.17, 0), solid(IRON)))
  parts.push(painted(new THREE.CylinderGeometry(0.6, 0.6, 0.2, near ? 20 : 9).translate(0, 0.14, 0), solid('#4a3323')))
  const lobes = [lobe(0, 0.24, 0, 0.42, 0.55), ...crown(4, V(0, 0.2, 0), V(0.34, 0.14, 0.34), 0.24, 53, 0.1)]
  const heart = V(0, 0.1, 0)
  parts.push(bush({ lobes, heart, leaves: 40, size: 0.16, seed: 12 }, detail))
  outwards(near ? 14 : 7, 0.36, 2).forEach((dir, i) => {
    parts.push(flower(skin(lobes, heart, dir), dir, near ? 0.105 : 0.13, ['#d9939a', '#f2e6d8', '#c4727a', '#ecc6bd'][i % 4], detail))
  })
  return join(parts)
}

/** A bear with a staff, carved in pale stone. */
function statue(detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const pale = solid('#cfc3b0', 0.6)
  const shaded = solid('#bbae9b', 0.6)
  const round = (at: THREE.Vector3, size: THREE.Vector3, paint = pale, fine = 2) =>
    painted(smooth(new THREE.IcosahedronGeometry(1, near ? fine : 1)).scale(size.x, size.y, size.z).translate(at.x, at.y, at.z), paint)
  const sides = near ? 8 : 4
  const parts = [
    board([0.84, 0.13, 0.84], V(0, 0.05, 0), STONE_DARK, detail),
    board([0.6, 0.4, 0.6], V(0, 0.3, 0), STONE, detail),
    board([0.74, 0.09, 0.74], V(0, 0.53, 0), STONE_DARK, detail),
    // Legs, body and head.
    round(V(-0.115, 0.68, 0), V(0.1, 0.14, 0.12)),
    round(V(0.115, 0.68, 0), V(0.1, 0.14, 0.12)),
    round(V(-0.12, 0.6, 0.06), V(0.1, 0.055, 0.14)),
    round(V(0.12, 0.6, 0.06), V(0.1, 0.055, 0.14)),
    round(V(0, 0.93, 0), V(0.21, 0.25, 0.18), pale, 3),
    round(V(0, 1.27, 0.02), V(0.185, 0.17, 0.165), pale, 3),
    round(V(-0.14, 1.41, 0), V(0.065, 0.065, 0.04)),
    round(V(0.14, 1.41, 0), V(0.065, 0.065, 0.04)),
    // The arm at its side, and the one that holds the staff.
    round(V(-0.165, 1.05, 0), V(0.08, 0.08, 0.08)),
    limb([V(-0.14, 1.09, 0), V(-0.2, 1.02, 0), V(-0.245, 0.93, 0.02), V(-0.255, 0.85, 0.05), V(-0.25, 0.79, 0.08)], [0.07, 0.078, 0.072, 0.064, 0.058], sides, pale),
    round(V(0.165, 1.05, 0), V(0.08, 0.08, 0.08)),
    limb([V(0.14, 1.09, 0), V(0.21, 1.03, 0.01), V(0.265, 0.98, 0.05), V(0.29, 0.965, 0.11), V(0.3, 0.98, 0.18)], [0.07, 0.078, 0.072, 0.064, 0.058], sides, pale),
    limb([V(0.3, 0.57, 0.2), V(0.3, 1.42, 0.2)], [0.024, 0.024], sides, shaded),
    round(V(0.3, 1.46, 0.2), V(0.06, 0.06, 0.06), shaded),
  ]
  if (near) {
    const carved = solid('#776b5d', 0.8)
    parts.push(
      round(V(0, 1.225, 0.16), V(0.085, 0.065, 0.07)),
      round(V(0, 1.255, 0.228), V(0.032, 0.022, 0.018), carved, 1),
      round(V(-0.07, 1.31, 0.168), V(0.02, 0.024, 0.014), carved, 1),
      round(V(0.07, 1.31, 0.168), V(0.02, 0.024, 0.014), carved, 1),
      round(V(-0.25, 0.79, 0.08), V(0.066, 0.066, 0.066)),
      round(V(0.3, 0.98, 0.19), V(0.07, 0.066, 0.066)),
      round(V(0, 0.9, 0.09), V(0.145, 0.17, 0.115), solid('#dbd0be', 0.7)),
    )
  }
  return join(parts)
}

function lamp(detail: PropDetail): PropModel {
  const near = detail === 'near'
  const iron = solid(IRON, 0.8)
  const parts = [
    turned(
      near
        ? [[0.19, 0], [0.19, 0.06], [0.14, 0.1], [0.13, 0.24], [0.075, 0.3], [0.09, 0.34], [0.05, 0.4], [0.042, 1.34], [0.075, 1.38], [0.04, 1.42], [0.05, 1.5], [0.13, 1.54], [0.13, 1.57], [0, 1.57]]
        : [[0.16, 0], [0.12, 0.26], [0.045, 0.34], [0.045, 1.5], [0.13, 1.56]],
      near ? 12 : 5,
      iron,
    ),
    turned([[0.23, 1.89], [0.235, 1.93], [0.1, 2.06], [0.05, 2.09], [0.045, 2.13], [0, 2.18]], near ? 12 : 5, iron),
  ]
  const glass = new THREE.CylinderGeometry(0.165, 0.105, 0.33, near ? 12 : 5).translate(0, 1.73, 0)
  if (near) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4
      parts.push(limb([V(Math.cos(a) * 0.112, 1.56, Math.sin(a) * 0.112), V(Math.cos(a) * 0.175, 1.9, Math.sin(a) * 0.175)], [0.014, 0.014], 4, iron))
    }
  }
  return { clay: join(parts), glass: painted(glass, solid('#ffffff', 1)) }
}

function fountain(detail: PropDetail): PropModel {
  const near = detail === 'near'
  const sides = near ? 32 : 10
  const rock = solid(STONE, 0.66)
  const clay = [
    turned([[1.0, -0.02], [1.0, 0.07], [0.92, 0.1], [0.9, 0.28], [0.99, 0.31], [1.0, 0.38], [0.95, 0.41], [0.82, 0.41], [0.79, 0.37], [0.78, 0.16], [0, 0.16]], sides, rock),
    turned([[0.27, 0.16], [0.26, 0.36], [0.15, 0.42], [0.11, 0.6], [0.13, 0.72], [0.24, 0.8], [0.46, 0.88], [0.5, 0.95], [0.47, 0.98], [0.42, 0.96], [0.3, 0.9], [0, 0.88]], near ? 24 : 8, rock),
    turned([[0.09, 0.88], [0.08, 1.04], [0.045, 1.1], [0.06, 1.18], [0.13, 1.25], [0.14, 1.29], [0, 1.27]], near ? 14 : 6, rock),
  ]
  const wet = solid('#ffffff', 0.86)
  const water = [
    painted(new THREE.CircleGeometry(0.8, sides).rotateX(-Math.PI / 2).translate(0, 0.33, 0), wet),
    painted(new THREE.CircleGeometry(0.44, near ? 24 : 8).rotateX(-Math.PI / 2).translate(0, 0.94, 0), wet),
  ]
  /** A string of water thrown out from the middle. */
  const jet = (a: number, from: [number, number], reach: number, lift: number, to: number, thick: number) => {
    const steps = near ? 7 : 3
    const path = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps
      const r = from[0] + reach * t
      return V(Math.cos(a) * r, lerp(from[1], to, t * t) + lift * 4 * t * (1 - t) * 0.5, Math.sin(a) * r)
    })
    return limb(path, path.map((_, k) => thick * lerp(1, 0.7, k / steps)), near ? 6 : 3, wet)
  }
  const spill = near ? 10 : 6
  for (let i = 0; i < spill; i++) water.push(jet((i / spill) * TAU, [0.45, 0.965], 0.17, 0.05, 0.32, 0.026))
  for (let i = 0; i < (near ? 6 : 4); i++) water.push(jet((i / (near ? 6 : 4)) * TAU + 0.3, [0.02, 1.28], 0.27, 0.46, 0.93, 0.022))
  return { clay: join(clay), water: join(water) }
}

const clayOnly = (build: (detail: PropDetail) => THREE.BufferGeometry) => (detail: PropDetail) => ({ clay: build(detail) })

const BUILD: Record<PropKind, (detail: PropDetail) => PropModel> = {
  bench: clayOnly(bench),
  lamp,
  signpost: clayOnly(signpost),
  rock: clayOnly(rock),
  flowerbed: clayOnly(flowerBed),
  fountain,
  statue: clayOnly(statue),
}

export function createProp(kind: PropKind, detail: PropDetail): PropModel {
  return BUILD[kind](detail)
}
