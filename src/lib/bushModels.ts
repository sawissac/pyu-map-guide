import * as THREE from 'three'
import { BARK, BARK_DARK, blade, clamp, foliage, GOLDEN, join, lerp, limb, type Lobe, lobe, outwards, painted, type PropDetail, skin, smooth, solid, stone, TAU, type Tint, UP, V } from './clayShapes'
import { SMALL_LEAVES } from './leafTexture'
import { mulberry32 } from './space'

/* Bushes for the campus, in world units. Each stands on y = 0. */

const BUSH = { dark: '#42562d', light: '#98a65b' }

/** A place on a bush where a leaf grows, and which way is out. */
type Spot = { at: THREE.Vector3; out: THREE.Vector3 }

/** Places spread evenly over some lobes, down to `from` (0 is level with `heart`). */
function spots(lobes: Lobe[], heart: THREE.Vector3, count: number, from: number, turn = 0): Spot[] {
  return outwards(count, from, turn)
    .map((out) => ({ at: skin(lobes, heart, out), out }))
    .filter(({ at }) => at.y > 0.03)
}

type Sprigs = { size: number; seed: number; dark: Tint; light: Tint; detail: PropDetail }

/** Real leaves that stand off a bush, up and outwards, so that its outline is ragged. Each is folded along its rib. */
function sprigs(places: Spot[], { size, seed, dark, light, detail }: Sprigs): THREE.BufferGeometry {
  const random = mulberry32(seed)
  const top = Math.max(...places.map(({ at }) => at.y))
  const position: number[] = []
  const normal: number[] = []
  const shade: number[] = []
  const index: number[] = []
  for (const { at, out } of places) {
    const stray = V(random() - 0.5, random() - 0.5, random() - 0.5)
    const along = out.clone().multiplyScalar(0.75).addScaledVector(UP, 0.45).addScaledVector(stray, 1.3).normalize()
    const across = along.clone().cross(out).normalize()
    const face = across.clone().cross(along).normalize()
    if (face.dot(out) < 0) face.negate()
    const long = size * (0.8 + random() * 0.45)
    const wide = long * 0.3
    const tone = 0.18 + 0.42 * (at.y / top) + 0.22 * (out.y * 0.5 + 0.5) + (random() - 0.5) * 0.3
    const root = at.clone().addScaledVector(out, -size * 0.22)
    const point = (t: number, side: number, lift: number) =>
      root.clone().addScaledVector(along, t * long).addScaledVector(across, side * wide).addScaledVector(face, lift * long)
    // Stalk, rib, tip, then the round edge on each side. The tip bends over.
    const leaf = [
      point(0, 0, 0), point(0.52, 0, 0.05), point(1, 0, -0.1),
      point(0.3, -0.92, 0.12), point(0.7, -0.84, 0.08), point(0.3, 0.92, 0.12), point(0.7, 0.84, 0.08),
    ]
    const light = [-0.28, -0.12, 0.1, 0.0, 0.08, 0.0, 0.08]
    const way = across.clone().cross(along).dot(face)
    for (const side of detail === 'near' ? [1, -1] : [1]) {
      const first = position.length / 3
      leaf.forEach((v, k) => {
        position.push(v.x, v.y, v.z)
        const n = face.clone().multiplyScalar(side * 0.6).add(out).addScaledVector(across, k < 3 ? 0 : k < 5 ? 0.4 : -0.4)
        normal.push(...n.normalize().toArray())
        shade.push(tone + light[k] - (side < 0 ? 0.12 : 0))
      })
      for (const [a, b, c] of [[0, 1, 3], [3, 1, 4], [4, 1, 2], [0, 5, 1], [5, 6, 1], [6, 2, 1]]) {
        if (side * way > 0) index.push(first + a, first + b, first + c)
        else index.push(first + a, first + c, first + b)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setIndex(index)
  const deep = new THREE.Color(dark)
  const bright = new THREE.Color(light)
  const color = new THREE.Color()
  let i = 0
  return painted(geometry, () => color.copy(deep).lerp(bright, clamp(shade[i++], 0, 1)))
}

type Bush = { lobes: Lobe[]; heart: THREE.Vector3; leaves: number; size: number; seed: number; dark?: Tint; light?: Tint }

/** A few soft mounds with leaves standing off them. */
export function bush({ lobes, heart, leaves, size, seed, dark = BUSH.dark, light = BUSH.light }: Bush, detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const places = spots(lobes, heart, near ? leaves : Math.round(leaves / 6), -0.55, seed)
  return join([
    foliage(lobes, { dark, light, leaf: SMALL_LEAVES, detail: near ? 5 : 2, seed }),
    sprigs(places, { size: near ? size : size * 1.7, seed, dark, light, detail }),
  ])
}

/** Five round petals and a yellow heart, facing `dir`. */
export function flower(at: THREE.Vector3, dir: THREE.Vector3, size: number, petal: Tint, detail: PropDetail): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const ball = () => new THREE.IcosahedronGeometry(1, 0)
  if (detail === 'near') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU
      parts.push(
        smooth(ball()).scale(size * 0.52, size * 0.2, size * 0.42).translate(size * 0.52, 0, 0).rotateZ(0.22).rotateY(a),
      )
    }
  } else parts.push(smooth(ball()).scale(size, size * 0.4, size))
  const petals = parts.map((part) => painted(part, solid(petal, 0.8)))
  const heart = painted(smooth(ball()).scale(size * 0.27, size * 0.2, size * 0.27).translate(0, size * 0.14, 0), solid('#d9ab55'))
  return join([...petals, heart])
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir))
    .translate(at.x, at.y, at.z)
}

function roundBush(detail: PropDetail): THREE.BufferGeometry {
  const lobes = [
    lobe(0, 0.26, 0, 0.47),
    lobe(0.36, 0.14, 0.12, 0.35),
    lobe(-0.34, 0.17, 0.14, 0.37),
    lobe(0.05, 0.13, -0.34, 0.36),
  ]
  return bush({ lobes, heart: V(0, 0.12, 0), leaves: 95, size: 0.206, seed: 2 }, detail)
}

function tallBush(detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const lobes = [
    lobe(0, 0.86, 0, 0.4, 1.3),
    lobe(0.24, 0.56, 0.1, 0.32, 1.15),
    lobe(-0.23, 0.6, 0.09, 0.33, 1.15),
    lobe(0.02, 0.55, -0.24, 0.32, 1.15),
  ]
  // Several stems from one root, which is what tells a shrub from a small tree.
  const stems = [0.4, 2.3, 3.6, 5.2].slice(0, near ? 4 : 2).map((a, i) =>
    limb(
      [V(Math.cos(a) * 0.07, -0.03, Math.sin(a) * 0.07), V(Math.cos(a) * 0.13, 0.2, Math.sin(a) * 0.13), V(Math.cos(a) * 0.24, 0.5, Math.sin(a) * 0.24)],
      [0.045, 0.034, 0.026],
      near ? 6 : 3,
      solid(i % 2 ? BARK : BARK_DARK),
    ),
  )
  return join([...stems, bush({ lobes, heart: V(0, 0.68, 0), leaves: 100, size: 0.213, seed: 4, dark: '#3a5233', light: '#899a5c' }, detail)])
}

function floweringBush(detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const lobes = [
    lobe(-0.12, 0.27, 0, 0.45),
    lobe(0.34, 0.2, 0.05, 0.4),
    lobe(0.02, 0.12, 0.32, 0.34),
    lobe(-0.44, 0.1, 0.06, 0.3),
  ]
  const heart = V(0, 0.12, 0)
  const blooms = spots(lobes, heart, near ? 12 : 8, 0.1, 1).map(({ at, out }, i) =>
    flower(at.addScaledVector(out, 0.05), out, near ? 0.105 : 0.12, ['#d9939a', '#ecc6bd', '#c4727a'][i % 3], detail),
  )
  return join([bush({ lobes, heart, leaves: 85, size: 0.2, seed: 7 }, detail), ...blooms])
}

/** Length of one piece of hedge. Pieces set this far apart make one hedge. */
export const HEDGE_LENGTH = 1.8

function hedge(detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const half = V(HEDGE_LENGTH / 2, 0.4, 0.27)
  const r = 0.12
  const grid: [number, number, number] = near ? [16, 6, 4] : [6, 2, 2]
  const geometry = smooth(new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2, ...grid))
  const position = geometry.getAttribute('position')
  const random = mulberry32(31)
  const depth = new Float32Array(position.count)
  const p = V(0, 0, 0)
  const inner = V(0, 0, 0)
  const room = half.clone().subScalar(r)
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    inner.copy(p).clamp(room.clone().negate(), room)
    const out = p.clone().sub(inner).normalize()
    const leaf = near ? random() : 0.6
    depth[i] = leaf
    p.copy(inner).addScaledVector(out, r + (leaf - 0.5) * 0.045)
    position.setXYZ(i, p.x, p.y + half.y - 0.12, p.z)
  }
  geometry.computeVertexNormals()
  const deep = new THREE.Color('#435a2f')
  const bright = new THREE.Color('#9ba85c')
  const out = new THREE.Color()
  let i = 0
  // Leaves on the top and both long sides. The ends stay flush, as the next piece starts there.
  const places: Spot[] = []
  const columns = near ? 11 : 7
  for (let c = 0; c < columns; c++) {
    for (const [y, z, up, side] of [
      [0.68, 0.14, 1, 0.25], [0.68, -0.14, 1, -0.25], [0.6, 0.27, 0.7, 0.7], [0.6, -0.27, 0.7, -0.7],
      ...(near ? [[0.4, 0.27, 0.15, 1], [0.4, -0.27, 0.15, -1], [0.19, 0.27, 0, 1], [0.19, -0.27, 0, -1]] : []),
    ]) {
      const x = ((c + 0.2 + random() * 0.6) / columns - 0.5) * (HEDGE_LENGTH - 0.12)
      places.push({ at: V(x, y + (random() - 0.5) * 0.12 * (1 - up), z), out: V(0, up, side).normalize() })
    }
  }
  const body = painted(geometry, (at, n) =>
      out.copy(deep).lerp(bright, clamp((0.3 + 0.4 * n.y + (0.45 * at.y) / 0.72) * lerp(0.6, 1.1, depth[i++]), 0, 1)),
    SMALL_LEAVES,
  )
  return join([body, sprigs(places, { size: near ? 0.19 : 0.24, seed: 33, dark: '#435a2f', light: '#9ba85c', detail })])
}

function rockyBush(detail: PropDetail): THREE.BufferGeometry {
  const near = detail === 'near'
  const lobes = [
    lobe(-0.05, 0.36, -0.16, 0.46),
    lobe(0.3, 0.2, -0.16, 0.36),
    lobe(-0.4, 0.2, -0.1, 0.36),
    lobe(-0.08, 0.16, 0.14, 0.34),
  ]
  return join([
    bush({ lobes, heart: V(-0.05, 0.16, -0.12), leaves: 95, size: 0.206, seed: 9 }, detail),
    stone(V(0.5, 0, 0.36), V(0.33, 0.27, 0.27), 5, detail, '#9a9287'),
    stone(V(-0.02, 0, 0.56), V(0.25, 0.19, 0.2), 9, detail, '#aaa092'),
    ...(near ? [stone(V(-0.52, 0, 0.42), V(0.17, 0.13, 0.15), 14, detail, '#8f887e')] : []),
  ])
}

export function grassClump(detail: PropDetail, spread = 1, seed = 41): THREE.BufferGeometry {
  const near = detail === 'near'
  const random = mulberry32(seed)
  const count = near ? 26 : 9
  const blades = Array.from({ length: count }, (_, i) => {
    const middle = i / count
    const turn = i * GOLDEN + random() * 0.5
    const r = 0.14 * Math.sqrt(1 - middle) * spread
    return blade({
      at: V(Math.cos(turn) * r, -0.02, -Math.sin(turn) * r),
      turn,
      length: lerp(0.52, 0.12, middle) * (0.8 + random() * 0.4) * spread,
      rise: lerp(0.4, 0.8, middle) * (0.85 + random() * 0.3) * spread,
      fall: lerp(0.2, 0.02, middle) * spread,
      width: (near ? 0.05 : 0.08) * spread,
      steps: near ? 5 : 2,
      fold: 0.35,
      dark: '#55703a',
      light: i % 3 ? '#afb76c' : '#94a257',
    })
  })
  return join(blades)
}

export type BushKind = 'round' | 'tall' | 'flowering' | 'hedge' | 'rocky' | 'grass'

const BUILD: Record<BushKind, (detail: PropDetail) => THREE.BufferGeometry> = {
  round: roundBush,
  tall: tallBush,
  flowering: floweringBush,
  hedge,
  rocky: rockyBush,
  grass: grassClump,
}

export function createBush(kind: BushKind, detail: PropDetail): THREE.BufferGeometry {
  return BUILD[kind](detail)
}
