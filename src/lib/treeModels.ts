import * as THREE from 'three'
import { BARK, BARK_DARK, clamp, crown, foliage, GOLDEN, join, lerp, limb, lobe, type Paint, painted, solid, TAU, type Tint, V } from './clayShapes'
import { NEEDLES, PETALS } from './leafTexture'

/*
 * The trees of the campus, in world units. Each stands on y = 0 and is one mesh of coloured clay. `leafTexture.ts` presses
 * the leaves into it. 'near' is for close up, 'mid' for a part of the campus, and 'far' for most of it.
 */

export type TreeKind = 'round' | 'layered' | 'narrow' | 'spreading' | 'flowering' | 'orange'
export type Detail = 'near' | 'mid' | 'far'

/** A trunk with a spreading foot, and branches reaching into the crown. */
function trunk(height: number, r: number, branches: [turn: number, from: number, reach: number, to: number][], detail: Detail, color: Tint = BARK): THREE.BufferGeometry[] {
  const sides = { near: 12, mid: 7, far: 5 }[detail]
  const stem = limb(
    [V(0, -0.03, 0), V(0, height * 0.12, 0), V(r * 0.25, height * 0.5, 0), V(0, height, r * 0.2)],
    [r * 1.75, r * 1.12, r * 0.86, r * 0.6],
    sides,
    solid(color),
    detail === 'near' ? 5 : 0,
  )
  if (detail !== 'near') return [stem]
  return [
    stem,
    ...branches.map(([turn, from, reach, to]) => {
      const dir = V(Math.cos(turn), 0, Math.sin(turn))
      return limb(
        [V(0, from, 0), dir.clone().multiplyScalar(reach * 0.55).setY(lerp(from, to, 0.42)), dir.clone().multiplyScalar(reach).setY(to)],
        [r * 0.6, r * 0.44, r * 0.26],
        6,
        solid(color),
      )
    }),
  ]
}

/** How finely a crown is cut. */
const CROWN = { near: 9, mid: 5, far: 2 }
/** The same for one of the three cushions of a layered tree, which are smaller. */
const CUSHION = { near: 6, mid: 3, far: 1 }

/** Full round crown, for roads and lawns. */
function roundTree(detail: Detail): THREE.BufferGeometry {
  const count = 8
  const lobes = [lobe(0, 2.0, 0, 0.98, 0.85), ...crown(count, V(0, 2.02, 0), V(0.78, 0.62, 0.78), 0.72, 11, -0.42)]
  return join([
    ...trunk(1.5, 0.2, [[0.3, 0.72, 0.8, 1.5], [2.5, 0.8, 0.75, 1.55], [4.3, 0.66, 0.7, 1.45]], detail),
    foliage(lobes, { dark: '#3f522b', light: '#9aa75c', detail: CROWN[detail], seed: 3 }),
  ])
}

/** Three round cushions of leaves, one above the other, with the trunk showing between them. */
function layeredTree(detail: Detail): THREE.BufferGeometry {
  const tiers: [y: number, spread: number, r: number, count: number][] = [
    [1.12, 0.62, 0.52, 5],
    [1.95, 0.42, 0.44, 4],
    [2.68, 0, 0.52, 0],
  ]
  const cushions = tiers.map(([y, spread, r, count], tier) => {
    const around = detail === 'far' ? 0 : count
    const lobes = [lobe(0, y, 0, around ? spread + 0.14 : spread + r * (count ? 0.92 : 1), around ? 0.52 : 0.5)]
    for (let i = 0; i < around; i++) {
      const a = (i / around) * TAU + tier * 0.7
      lobes.push(lobe(Math.cos(a) * spread, y - 0.03 + (i % 2) * 0.06, Math.sin(a) * spread, r, 0.6))
    }
    return foliage(lobes, { dark: '#34502f', light: '#8fa65a', detail: CUSHION[detail], seed: 21 + tier })
  })
  return join([...trunk(2.6, 0.15, [[0.9, 0.55, 0.62, 1.05], [3.1, 0.5, 0.6, 1.02], [5.0, 1.35, 0.4, 1.85]], detail), ...cushions])
}

/** A rain tree: a low, very wide umbrella on a thick trunk. */
function spreadingTree(detail: Detail): THREE.BufferGeometry {
  const count = 11
  const lobes = [lobe(0, 2.75, 0, 1.55, 0.5)]
  for (let i = 0; i < count; i++) {
    // An outer ring, and a few on top of it.
    const high = i >= count - 4
    const a = i * GOLDEN + 0.4
    const out = high ? 0.75 : 1.55
    lobes.push(lobe(Math.cos(a) * out, high ? 3.12 : 2.62 + (i % 3) * 0.07, Math.sin(a) * out, high ? 0.82 : 0.95, high ? 0.62 : 0.58))
  }
  return join([
    ...trunk(2.3, 0.3, [[0.3, 0.8, 1.55, 2.4], [1.9, 1.0, 1.4, 2.45], [3.4, 0.75, 1.55, 2.4], [5.0, 0.95, 1.45, 2.45]], detail, BARK_DARK),
    foliage(lobes, { dark: '#38502c', light: '#8d9f55', detail: CROWN[detail], seed: 14 }),
  ])
}

/** A small tree in pink bloom. */
function floweringTree(detail: Detail): THREE.BufferGeometry {
  const count = 9
  const lobes = [lobe(0, 1.95, 0, 0.82, 0.82), ...crown(count, V(0, 1.98, 0), V(0.86, 0.5, 0.86), 0.62, 47, -0.4)]
  return join([
    ...trunk(1.45, 0.16, [[0.8, 0.5, 0.85, 1.5], [2.9, 0.62, 0.8, 1.5], [4.9, 0.55, 0.78, 1.45]], detail, BARK_DARK),
    foliage(lobes, { leaf: PETALS, dark: '#ad5a70', light: '#f3b5bd', detail: CROWN[detail], seed: 6, patchy: 0.3 }),
  ])
}

function orangeTree(detail: Detail): THREE.BufferGeometry {
  const count = 7
  const lobes = [lobe(0, 1.95, 0, 0.78, 1.05), ...crown(count, V(0, 1.98, 0), V(0.6, 0.66, 0.6), 0.62, 29, -0.5)]
  return join([
    ...trunk(1.4, 0.15, [[1.1, 0.62, 0.6, 1.4], [3.4, 0.55, 0.62, 1.35], [5.2, 0.7, 0.55, 1.45]], detail),
    foliage(lobes, { dark: '#93472a', light: '#e6a662', detail: CROWN[detail], seed: 8, patchy: 0.34 }),
  ])
}

/** One tall flame, widest below its middle, with soft furrows that wind up it. */
function narrowTree(detail: Detail): THREE.BufferGeometry {
  const near = detail === 'near'
  const [foot, top, wide] = [0.36, 3.15, 0.54]
  const [sides, rings] = { near: [26, 20], mid: [14, 10], far: [7, 5] }[detail]
  const position: number[] = []
  const furrow: number[] = []
  const index: number[] = []
  for (let k = 0; k <= rings; k++) {
    const t = k / rings
    const r = wide * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.72)
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU
      const wave = detail !== 'far' ? 0.6 * Math.sin(a * 5 + t * 5) + 0.4 * Math.sin(a * 3 - t * 9 + 1) : 0
      const reach = r * (1 + 0.075 * wave)
      position.push(Math.cos(a) * reach, lerp(foot, top, t), Math.sin(a) * reach)
      furrow.push(wave)
      if (k === 0) continue
      const b = (k - 1) * sides
      const j = (i + 1) % sides
      index.push(b + i, b + sides + i, b + j, b + j, b + sides + i, b + sides + j)
    }
  }
  const flame = new THREE.BufferGeometry()
  flame.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  flame.setIndex(index)
  flame.computeVertexNormals()
  const deep = new THREE.Color('#384f34')
  const bright = new THREE.Color('#87985f')
  const out = new THREE.Color()
  let i = 0
  const paint: Paint = (at, n) => {
    const t = 0.3 * (n.y * 0.5 + 0.5) + (0.55 * (at.y - foot)) / (top - foot) + 0.12 + 0.13 * furrow[i++]
    return out.copy(deep).lerp(bright, clamp(t, 0, 1))
  }
  return join([
    limb([V(0, -0.03, 0), V(0, 0.15, 0), V(0, 0.7, 0)], [0.19, 0.12, 0.1], near ? 8 : 5, solid(BARK)),
    painted(flame, paint, NEEDLES),
  ])
}

const BUILD: Record<TreeKind, (detail: Detail) => THREE.BufferGeometry> = {
  round: roundTree,
  layered: layeredTree,
  narrow: narrowTree,
  spreading: spreadingTree,
  flowering: floweringTree,
  orange: orangeTree,
}

export function createTree(kind: TreeKind, detail: Detail): THREE.BufferGeometry {
  return BUILD[kind](detail)
}
