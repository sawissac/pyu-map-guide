import * as THREE from 'three'
import { cellOf, joinParts, type Parts } from './culling'
import { sampleGround } from './groundField'
import { keptClear } from './outlines'
import { MAP_H, MAP_W, MAP_X, MAP_Y, SCALE, mapOutline, mulberry32, pointInPolygon, toWorld } from './space'

/*
 * Grass tufts and flowers, set out in patches the way they seed themselves. Every stem starts just under the lawn,
 * which is flat at y = 0, so nothing floats.
 */

const ROOT = -0.03
const PATCHES = 210

const BLADES = ['#5c8f34', '#74a83c', '#8dbb4a', '#4c7f35'].map((c) => new THREE.Color(c))
const STEM = new THREE.Color('#5d8d38')
const WHITE = { petal: new THREE.Color('#fffdf4'), heart: new THREE.Color('#f2b52c') }
const YELLOW = { petal: new THREE.Color('#ffd02e'), heart: new THREE.Color('#c9741c') }

class Clump {
  private readonly position: number[] = []
  private readonly color: number[] = []

  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, low: THREE.Color, high = low) {
    this.position.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    this.color.push(low.r, low.g, low.b, low.r, low.g, low.b, high.r, high.g, high.b)
  }

  /** A three-sided spike, so it has a lit and a shaded side from anywhere. */
  spike(foot: THREE.Vector3, tip: THREE.Vector3, width: number, turn: number, low: THREE.Color, high: THREE.Color) {
    const ring = [0, 1, 2].map((i) => {
      const a = turn + (i / 3) * Math.PI * 2
      return new THREE.Vector3(foot.x + Math.cos(a) * width, foot.y, foot.z + Math.sin(a) * width)
    })
    ring.forEach((p, i) => this.triangle(ring[(i + 1) % 3], p, tip, low, high))
  }

  build() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    geometry.computeVertexNormals()
    return geometry
  }
}

function tuft(clump: Clump, x: number, z: number, random: () => number) {
  const blades = 5 + Math.floor(random() * 4)
  const size = 0.7 + random() * 0.6
  for (let i = 0; i < blades; i++) {
    const a = random() * Math.PI * 2
    const spread = random() * 0.2 * size
    const foot = new THREE.Vector3(x + Math.cos(a) * spread, ROOT, z + Math.sin(a) * spread)
    const lean = 0.08 + random() * 0.2
    const tip = new THREE.Vector3(foot.x + Math.cos(a) * lean, (0.26 + random() * 0.3) * size, foot.z + Math.sin(a) * lean)
    const color = BLADES[Math.floor(random() * BLADES.length)]
    clump.spike(foot, tip, 0.05 * size, a, color.clone().multiplyScalar(0.62), color.clone().multiplyScalar(1.08))
  }
}

function flower(clump: Clump, x: number, z: number, { petal, heart }: typeof WHITE, random: () => number) {
  const size = 0.8 + random() * 0.5
  const height = (0.36 + random() * 0.24) * size
  const lean = random() * Math.PI * 2
  const head = new THREE.Vector3(x + Math.cos(lean) * 0.06, height, z + Math.sin(lean) * 0.06)
  clump.spike(new THREE.Vector3(x, ROOT, z), head, 0.035, lean, STEM, STEM)
  // A leaf at the foot ties it to the lawn.
  clump.spike(
    new THREE.Vector3(x, ROOT, z),
    new THREE.Vector3(x + Math.cos(lean + 2) * 0.2, 0.13, z + Math.sin(lean + 2) * 0.2),
    0.045,
    lean,
    STEM,
    BLADES[2],
  )
  const petals = 6
  const reach = 0.19 * size
  const shade = petal.clone().multiplyScalar(0.86)
  for (let i = 0; i < petals; i++) {
    const a = lean + (i / petals) * Math.PI * 2
    const at = (angle: number, r: number, y: number) =>
      new THREE.Vector3(head.x + Math.cos(angle) * r, head.y + y, head.z + Math.sin(angle) * r)
    const left = at(a + 0.42, reach * 0.72, 0.035)
    const right = at(a - 0.42, reach * 0.72, 0.035)
    clump.triangle(head, left, right, shade, petal)
    clump.triangle(right, left, at(a, reach, 0.015), petal, petal)
  }
  const dome = new THREE.Vector3(head.x, head.y + 0.1 * size, head.z)
  for (let i = 0; i < 5; i++) {
    const rim = (k: number) => {
      const a = (k / 5) * Math.PI * 2
      return new THREE.Vector3(head.x + Math.cos(a) * 0.075 * size, head.y + 0.035, head.z + Math.sin(a) * 0.075 * size)
    }
    clump.triangle(rim(i + 1), rim(i), dome, heart)
  }
}

/** Open lawn, clear of everything on the map. */
function isLawn(x: number, y: number, edge: ReturnType<typeof mapOutline>) {
  const { road, water, building, paved } = sampleGround(x, y)
  return road > 0.55 && water > 0.8 && building > 0.9 && paved > 0.5 && pointInPolygon(x, y, edge) && !keptClear([x, y], 2)
}

/** Every tuft and flower in one mesh, of which each square of the map can be left out. */
export function createMeadowParts(): Parts {
  const random = mulberry32(70707)
  const clumps = new Map<string, Clump>()
  const clumpAt = (x: number, z: number) => {
    const cell = cellOf(x, z)
    const clump = clumps.get(cell) ?? new Clump()
    clumps.set(cell, clump)
    return clump
  }
  const edge = mapOutline()
  let made = 0
  for (let tries = 0; made < PATCHES && tries < PATCHES * 12; tries++) {
    const px = MAP_X + 20 + random() * (MAP_W - 40)
    const py = MAP_Y + 20 + random() * (MAP_H - 40)
    if (!isLawn(px, py, edge)) continue
    made += 1
    const reach = 10 + random() * 16
    const place = (draw: (x: number, z: number) => void, count: number) => {
      for (let i = 0; i < count; i++) {
        const a = random() * Math.PI * 2
        // Thicker towards the middle.
        const r = reach * random() ** 0.75
        const x = px + Math.cos(a) * r
        const y = py + Math.sin(a) * r
        if (isLawn(x, y, edge)) draw(...toWorld([x, y]))
      }
    }
    place((x, z) => tuft(clumpAt(x, z), x, z, random), Math.round((reach * reach * SCALE) / 3.2) + 5)
    const kind = random()
    if (kind < 0.72) {
      const mix = kind < 0.32 ? [WHITE] : kind < 0.6 ? [YELLOW] : [WHITE, YELLOW]
      place((x, z) => flower(clumpAt(x, z), x, z, mix[Math.floor(random() * mix.length)], random), 5 + Math.floor(random() * 7))
    }
  }
  return joinParts([...clumps.values()].map((clump) => clump.build()))
}
