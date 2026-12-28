import * as THREE from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { LEAVES, PLAIN, type Leaf } from './leafTexture'
import { mulberry32 } from './space'

/** What the models of trees, bushes and props are put together from. Every part is coloured clay, ready to be merged. */

export type Tint = THREE.ColorRepresentation
/** Bushes and props have two models: one for close up, and a light one. */
export type PropDetail = 'near' | 'far'
export type Paint = (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export const { clamp, lerp, smoothstep } = THREE.MathUtils
export const TAU = Math.PI * 2
export const GOLDEN = Math.PI * (3 - Math.sqrt(5))
export const UP = V(0, 1, 0)

export const BARK = '#77573f'
export const BARK_DARK = '#604638'

/** Colours a geometry and leaves it with only what the clay material reads, so that any two can be merged. */
export function painted(geometry: THREE.BufferGeometry, paint: Paint, leaf: Leaf = PLAIN): THREE.BufferGeometry {
  geometry.deleteAttribute('uv')
  const solid = geometry.index ? geometry : mergeVertices(geometry, 1e-4)
  const position = solid.getAttribute('position')
  const normal = solid.getAttribute('normal')
  const colors = new Float32Array(position.count * 3)
  const p = V(0, 0, 0)
  const n = V(0, 0, 0)
  for (let i = 0; i < position.count; i++) {
    paint(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i)).toArray(colors, i * 3)
  }
  solid.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  solid.setAttribute('leaf', new THREE.BufferAttribute(new Float32Array(position.count).fill(leaf), 1))
  return solid
}

/** One colour, a little darker underneath. */
export function solid(color: Tint, under = 0.72): Paint {
  const base = new THREE.Color(color)
  const out = new THREE.Color()
  return (_, n) => out.copy(base).multiplyScalar(lerp(under, 1.04, n.y * 0.5 + 0.5))
}

export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return geometry
}

/** Shares the normals of a faceted shape, so it looks round. */
export function smooth(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('normal')
  const shared = mergeVertices(geometry, 1e-3)
  shared.computeVertexNormals()
  return shared
}

/** One ball of leaves. `tall` stretches it upwards. */
export type Lobe = { at: THREE.Vector3; r: number; tall: number }

export const lobe = (x: number, y: number, z: number, r: number, tall = 1): Lobe => ({ at: V(x, y, z), r, tall })

/** How deep a point is in a lobe: 0 at the centre, 1 on its surface. */
export const depthIn = (p: THREE.Vector3, { at, r, tall }: Lobe) => Math.hypot(p.x - at.x, (p.y - at.y) / tall, p.z - at.z) / r

/** Lobes spread evenly over an egg shape, down to `from` (-1 is its foot, 1 its top). */
export function crown(count: number, centre: THREE.Vector3, size: THREE.Vector3, r: number, seed: number, from = -0.6): Lobe[] {
  const random = mulberry32(seed)
  return Array.from({ length: count }, (_, i) => {
    const y = lerp(0.97, from, (i + 0.35) / count)
    const ring = Math.sqrt(1 - y * y)
    const a = i * GOLDEN + random() * 0.5
    const dir = V(Math.cos(a) * ring, y, Math.sin(a) * ring).multiplyScalar(0.97 + random() * 0.06)
    return { at: dir.multiply(size).add(centre), r: r * (0.92 + random() * 0.16), tall: 1 }
  })
}

export type Leaves = { dark: Tint; light: Tint; detail: number; seed: number; bump?: number; patchy?: number; leaf?: Leaf }

/** How softly the lumps of a crown run into each other, in world units. Much more, and they melt into one egg. */
const BLEND = 0.035

/** How far a point is outside the lumps, below 0 when inside. The lumps are blended, so there are no sharp creases. */
function outside(p: THREE.Vector3, lobes: Lobe[]): number {
  let sum = 0
  for (const l of lobes) sum += Math.exp(-((depthIn(p, l) - 1) * l.r) / BLEND)
  return -Math.log(sum) * BLEND
}

/**
 * A crown of leaves in one piece: a single ball, pulled in from all sides until it lies on the lumps. `detail` is how
 * finely the ball is cut.
 */
export function foliage(lobes: Lobe[], { dark, light, detail, seed, bump = 0.025, patchy = 0.12, leaf = LEAVES }: Leaves): THREE.BufferGeometry {
  const box = new THREE.Box3()
  for (const { at, r, tall } of lobes) box.union(new THREE.Box3(V(at.x - r, at.y - r * tall, at.z - r), V(at.x + r, at.y + r * tall, at.z + r)))
  const middle = box.getCenter(V(0, 0, 0))
  const half = box.getSize(V(0, 0, 0)).multiplyScalar(0.62)
  const foot = Math.max(0, box.min.y)

  const geometry = smooth(new THREE.IcosahedronGeometry(1, detail))
  const position = geometry.getAttribute('position')
  const lumps = new Float32Array(position.count)
  const phase = mulberry32(seed)() * 20
  const dir = V(0, 0, 0)
  const p = V(0, 0, 0)
  for (let i = 0; i < position.count; i++) {
    dir.fromBufferAttribute(position, i)
    const leafy = Math.sin(dir.x * 8.3 + phase) * Math.sin(dir.y * 7.7 + phase * 1.7) * Math.sin(dir.z * 8.9 - phase)
    lumps[i] = leafy
    dir.multiply(half)
    // In from the outside in small steps, and then halving, to the first place that touches the leaves.
    let [near, far] = [0, 1]
    for (let step = 1; step > 0; step -= 0.04) {
      if (outside(p.copy(middle).addScaledVector(dir, step), lobes) < 0) {
        near = step
        break
      }
      far = step
    }
    for (let n = 0; n < 7; n++) {
      const mid = (near + far) / 2
      if (outside(p.copy(middle).addScaledVector(dir, mid), lobes) < 0) near = mid
      else far = mid
    }
    p.copy(middle).addScaledVector(dir, near * (1 + leafy * bump))
    // Leaves that would be under the ground lie on it.
    position.setXYZ(i, p.x, Math.max(p.y, -0.02), p.z)
  }
  geometry.computeVertexNormals()

  const deep = new THREE.Color(dark)
  const bright = new THREE.Color(light)
  const color = new THREE.Color()
  let i = 0
  return painted(geometry, (at, n) => {
    // Where two lumps are equally close there is a dip between them, and less light.
    const [first, second = 9] = lobes.map((l) => depthIn(at, l)).sort((a, b) => a - b)
    const open = smoothstep(second - first, -0.04, 0.34)
    const high = (at.y - foot) / (box.max.y - foot)
    const patch = Math.sin(at.x * 2.1 + phase) * Math.cos(at.z * 2.3 - phase) * patchy * 0.5
    const t = (0.5 * (n.y * 0.5 + 0.5) + 0.5 * high + patch + lumps[i++] * 0.05) * lerp(0.42, 1, open)
    return color.copy(deep).lerp(bright, clamp(t * 1.12, 0, 1))
  }, leaf)
}

/** A round limb through some points, with a thickness at each. `flute` presses that many furrows into its foot. */
export function limb(points: THREE.Vector3[], radii: number[], sides: number, paint: Paint, flute = 0): THREE.BufferGeometry {
  const position: number[] = []
  const index: number[] = []
  const turn = new THREE.Quaternion()
  points.forEach((point, k) => {
    const along = points[Math.min(k + 1, points.length - 1)].clone().sub(points[Math.max(k - 1, 0)]).normalize()
    turn.setFromUnitVectors(UP, along)
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU
      const r = radii[k] * (1 + (flute && k < 2 ? (k ? 0.04 : 0.12) * Math.cos(a * flute) : 0))
      const v = V(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(turn).add(point)
      position.push(v.x, v.y, v.z)
      if (k === 0) continue
      const b = (k - 1) * sides
      const j = (i + 1) % sides
      index.push(b + i, b + sides + i, b + j, b + j, b + sides + i, b + sides + j)
    }
  })
  const end = (points.length - 1) * sides
  for (let i = 1; i < sides - 1; i++) index.push(end, end + i + 1, end + i)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return painted(geometry, paint)
}

export type Blade = {
  at: THREE.Vector3
  turn: number
  length: number
  /** Height it climbs to, and how far its tip then falls. */
  rise: number
  fall: number
  width: number
  steps: number
  /** How deep its edge is cut, 0 to 1. */
  cut?: number
  /** How far its edges hang below its spine, as a share of its width. */
  fold?: number
  dark: Tint
  light: Tint
}

/** A long leaf that arches over, with an upper and a lower side. */
export function blade({ at, turn, length, rise, fall, width, steps, cut = 0, fold = 0.3, dark, light }: Blade): THREE.BufferGeometry {
  const position: number[] = []
  const index: number[] = []
  const shade: number[] = []
  for (const side of [1, -1]) {
    const first = position.length / 3
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const out = length * (t - 0.18 * t * t * (fall > 0 ? 1 : 0))
      const up = rise * Math.sin(Math.min(t * 1.25, 1) * Math.PI * 0.5) - fall * t * t * t
      const notch = k % 2 && k < steps ? 1 - cut : 1
      const wide = width * Math.pow(Math.sin(Math.PI * (0.1 + t * 0.9)), 0.7) * notch * (k === steps ? 0 : 1)
      const thick = side < 0 ? -0.02 : 0
      position.push(out, up + thick, 0, out + wide * 0.25, up - wide * fold + thick * 0.5, wide, out + wide * 0.25, up - wide * fold + thick * 0.5, -wide)
      const s = side > 0 ? 0.35 + t * 0.5 : 0.3
      shade.push(s, s + 0.2, s + 0.2)
      if (k === 0) continue
      const a = first + (k - 1) * 3
      const b = a + 3
      const faces = [a, a + 1, b, b, a + 1, b + 1, a, b, a + 2, b, b + 2, a + 2]
      for (let f = 0; f < faces.length; f += 3) {
        if (side > 0) index.push(faces[f], faces[f + 1], faces[f + 2])
        else index.push(faces[f], faces[f + 2], faces[f + 1])
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  geometry.rotateY(turn).translate(at.x, at.y, at.z)
  const deep = new THREE.Color(dark)
  const bright = new THREE.Color(light)
  const out = new THREE.Color()
  let i = 0
  return painted(geometry, () => out.copy(deep).lerp(bright, clamp(shade[i++], 0, 1)))
}

/** Where a line from inside the foliage comes out of it. */
export function skin(lobes: Lobe[], from: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 {
  let far = 0
  for (const { at, r, tall } of lobes) {
    const squash = V(1, 1 / tall, 1)
    const to = at.clone().sub(from).multiply(squash)
    const way = dir.clone().multiply(squash)
    const along = to.dot(way) / way.lengthSq()
    const gap = (r * r - to.lengthSq()) / way.lengthSq() + along * along
    if (gap > 0) far = Math.max(far, along + Math.sqrt(gap))
  }
  return from.clone().addScaledVector(dir, far)
}

/** Directions spread evenly over the upper part of a ball. */
export function outwards(count: number, from: number, turn = 0): THREE.Vector3[] {
  return Array.from({ length: count }, (_, i) => {
    const y = lerp(0.95, from, (i + 0.5) / count)
    const ring = Math.sqrt(1 - y * y)
    return V(Math.cos(i * GOLDEN + turn) * ring, y, Math.sin(i * GOLDEN + turn) * ring)
  })
}

/** A block with worn edges, centred on `at`. */
export function board([w, h, d]: [number, number, number], at: THREE.Vector3, color: Tint, detail: PropDetail, turn?: THREE.Euler): THREE.BufferGeometry {
  const geometry =
    detail === 'near' ? new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.34) : new THREE.BoxGeometry(w, h, d)
  if (turn) geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(turn))
  geometry.translate(at.x, at.y, at.z)
  return painted(geometry, solid(color))
}

/** A flat outline given some thickness, centred front to back. */
export function cutOut(outline: [number, number][], thick: number, color: Tint, detail: PropDetail): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const bevel = detail === 'near' ? thick * 0.34 : 0
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thick - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  }).translate(0, 0, -thick / 2 + bevel)
  return painted(geometry, solid(color))
}

/** A turned shape: radius and height pairs, from the foot up. */
export function turned(profile: [number, number][], sides: number, paint: Paint): THREE.BufferGeometry {
  return painted(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), paint)
}

/** A stone of a few big flat faces with crisp edges. Sunk slightly into the ground. */
export function stone(at: THREE.Vector3, size: THREE.Vector3, seed: number, detail: PropDetail, color: Tint = '#968e83'): THREE.BufferGeometry {
  const random = mulberry32(seed)
  const count = detail === 'near' ? 11 : 8
  const cuts = Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count
    const a = i * GOLDEN + random() * 1.1
    const ring = Math.sqrt(1 - y * y)
    const dir = V(Math.cos(a) * ring, y + (random() - 0.5) * 0.3, Math.sin(a) * ring).normalize()
    return new THREE.Plane(dir, -(0.76 + random() * 0.2))
  })
  // The corners: wherever three cuts meet with no other cut in the way.
  const corners = cuts.map((): THREE.Vector3[] => [])
  const across = new THREE.Matrix3()
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      for (let k = j + 1; k < count; k++) {
        const [a, b, c] = [cuts[i], cuts[j], cuts[k]]
        across.set(...a.normal.toArray(), ...b.normal.toArray(), ...c.normal.toArray())
        if (Math.abs(across.determinant()) < 0.02) continue
        const corner = V(-a.constant, -b.constant, -c.constant).applyMatrix3(across.invert())
        if (cuts.some((cut) => cut.distanceToPoint(corner) > 1e-6)) continue
        for (const face of [i, j, k]) corners[face].push(corner)
      }
    }
  }
  const points = corners.flat().map((corner) => corner.clone().multiply(size))
  return painted(new ConvexGeometry(points).translate(at.x, at.y + size.y * 0.34, at.z), solid(color, 0.55))
}
