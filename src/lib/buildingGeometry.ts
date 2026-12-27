import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { LANDMARKS } from '../data/campus'
import type { MapPoint } from '../data/types'
import { joinParts, type Parts } from './culling'
import { BUILDINGS, isTiled, type PlainBuilding } from './plainBuildings'
import { SURFACE, createChimney, createCross, createRoof, roofPlan, roofRise } from './roofGeometry'
import { SCALE, clipToMap, mulberry32, toWorld } from './space'

const STOREY = 1.12
const WINDOW_PITCH = 1.55

const TONES = {
  stone: new THREE.Color('#d5d9dc'),
  cream: new THREE.Color('#f3e6c6'),
}

/** Landmark each footprint belongs to. Its place in the list is what the shader highlights by. */
const CAMPUS_INDEX = new Map(LANDMARKS.flatMap((b, i) => b.footprints.map((id) => [id, i] as const)))
const NOT_CAMPUS = 999

/** Charcoal clay, for every tiled roof the campus map gives no colour. */
const SLATE = new THREE.Color('#5b6164')
/** Boards under the eaves. */
const TIMBER = new THREE.Color('#a8663a')
const NO_CHIMNEY = ['store', 'chapel', 'arena']
/** One chimney per landmark, on its main wing. */
const CHIMNEYS = new Set(LANDMARKS.filter((b) => !NO_CHIMNEY.includes(b.use)).map((b) => b.footprints[0]))
/** Buildings with a cross on the peak of the roof. */
const CROSSES = new Set(LANDMARKS.filter((b) => b.use === 'chapel').map((b) => b.footprints[0]))

/** Softens every corner of a footprint, the way clay slumps at an edge. */
function roundCorners(points: THREE.Vector2[], radius: number, steps = 3): THREE.Vector2[] {
  const out: THREE.Vector2[] = []
  const n = points.length
  for (let i = 0; i < n; i++) {
    const prev = points[(i + n - 1) % n]
    const here = points[i]
    const next = points[(i + 1) % n]
    const r = Math.min(radius, here.distanceTo(prev) * 0.35, here.distanceTo(next) * 0.35)
    const from = here.clone().lerp(prev, r / here.distanceTo(prev))
    const to = here.clone().lerp(next, r / here.distanceTo(next))
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      out.push(
        new THREE.Vector2(
          (1 - t) ** 2 * from.x + 2 * t * (1 - t) * here.x + t * t * to.x,
          (1 - t) ** 2 * from.y + 2 * t * (1 - t) * here.y + t * t * to.y,
        ),
      )
    }
  }
  return out
}

function paint(
  geometry: THREE.BufferGeometry,
  color: THREE.Color,
  seed: number,
  id: number,
  surface: number = SURFACE.plain,
): THREE.BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry
  const count = plain.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3)
  plain.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  if (!plain.getAttribute('aWall')) {
    const wall = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) wall.set([surface, 0, seed, id], i * 4)
    plain.setAttribute('aWall', new THREE.BufferAttribute(wall, 4))
  }
  plain.deleteAttribute('uv')
  return plain
}

/** A rounded slab following the footprint. y0 is its underside. */
function slab(outline: THREE.Vector2[], y0: number, thickness: number, offset: number, bevel = 0.12) {
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
    depth: Math.max(0.01, thickness - bevel * 2),
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: offset - bevel,
    bevelSegments: 2,
    steps: 1,
  })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y0 + bevel, 0)
  return geometry
}

/** Vertical walls, with a window grid laid out per edge. */
function walls(outline: THREE.Vector2[], height: number, seed: number, id: number) {
  const position: number[] = []
  const wall: number[] = []
  const storeys = Math.max(1, Math.round(height / STOREY))
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    const length = a.distanceTo(b)
    if (length < 1e-4) continue
    const windows = Math.floor(length / WINDOW_PITCH)
    const u0 = windows > 0 ? i * 64 : -1
    const u1 = windows > 0 ? i * 64 + windows : -1
    const corners = [
      [a, 0, u0, 0],
      [b, 0, u1, 0],
      [b, height, u1, storeys],
      [a, 0, u0, 0],
      [b, height, u1, storeys],
      [a, height, u0, storeys],
    ] as const
    for (const [p, y, u, v] of corners) {
      position.push(p.x, y, -p.y)
      wall.push(u, v, seed, id)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 4))
  geometry.computeVertexNormals()
  return geometry
}

type Shell = {
  /** Outline in shape space, counter-clockwise. */
  raw: THREE.Vector2[]
  outline: THREE.Vector2[]
  /** Outline of the roof, eaves included. */
  eaves: THREE.Vector2[]
  height: number
  tiled: boolean
}

/** Map outline in shape space, counter-clockwise. */
function toShape(points: MapPoint[]) {
  const shape = points.map((p) => {
    const [x, z] = toWorld(p)
    return new THREE.Vector2(x, -z)
  })
  // Shape space flips the map's y axis, so restore counter-clockwise order.
  return THREE.ShapeUtils.isClockWise(shape) ? shape.reverse() : shape
}

/** Walls-and-roof outline of a building, or null where the map's edge leaves nothing worth building. */
function shellOf(building: PlainBuilding): Shell | null {
  const footprint = clipToMap(building.points)
  if (footprint.length < 3) return null
  const raw = toShape(footprint)
  return {
    raw,
    outline: roundCorners(raw, 0.32),
    eaves: toShape(building.roofPoints),
    height: building.height * SCALE,
    tiled: isTiled(building),
  }
}

const eavesOf = (height: number) => height - 0.2

/** Height of a building's top over a point on the map, in world units. */
export function roofTop(building: PlainBuilding, at: MapPoint): number {
  const shell = shellOf(building)
  if (!shell) return building.height * SCALE
  if (!shell.tiled) return shell.height + 0.2
  const [x, z] = toWorld(at)
  return eavesOf(shell.height) + roofRise(roofPlan(shell.eaves), new THREE.Vector2(x, -z)) + 0.2
}

const STORE_BANDS = [
  { color: new THREE.Color('#fbfbf7'), depth: 0.42 },
  { color: new THREE.Color('#e8782a'), depth: 0.13 },
  { color: new THREE.Color('#2f8a57'), depth: 0.13 },
  { color: new THREE.Color('#d8453a'), depth: 0.13 },
]

type Built = {
  /** Clay slabs and walls, whose edges get softened. */
  soft: THREE.BufferGeometry[]
  /** Roofs, which keep their own shading. */
  crisp: THREE.BufferGeometry[]
}

function buildOne(building: PlainBuilding, order: number): Built {
  const random = mulberry32(order * 7919 + 13)
  const seed = Math.floor(random() * 997)
  const id = CAMPUS_INDEX.get(building.id) ?? NOT_CAMPUS
  const shell = shellOf(building)
  if (!shell) return { soft: [], crisp: [] }
  const { raw, outline, eaves: roof, height, tiled } = shell
  const landmark = LANDMARKS[id]
  const tone = TONES[building.tone].clone().multiplyScalar(0.9 + random() * 0.16)
  const soft = [
    paint(slab(outline, -0.05, 0.42, 0.16, 0.1), tone.clone().multiplyScalar(0.6), seed, id),
    paint(walls(outline, height - 0.2, seed, id), tone, seed, id),
  ]

  if (!tiled) {
    const top = roundCorners(roof, 0.32)
    soft.push(paint(slab(top, height - 0.42, 0.46, 0), tone.clone().multiplyScalar(1.1), seed, id))
    soft.push(paint(slab(outline, height - 0.1, 0.3, -0.34, 0.08), tone.clone().multiplyScalar(0.82), seed, id))
    if (landmark?.use === 'store') {
      // The shop front's striped band, just above the door.
      let y = Math.min(height - 0.1, 2)
      for (const { color, depth } of STORE_BANDS) {
        soft.push(paint(slab(top, y - depth, depth, 0.1, 0.03), color, seed, id))
        y -= depth
      }
    }
    return { soft, crisp: [] }
  }

  const plan = roofPlan(roof)
  const eaves = eavesOf(height)
  const tiles = landmark ? new THREE.Color(landmark.roofColor) : SLATE.clone().multiplyScalar(0.85 + random() * 0.35)
  soft.push(paint(slab(plan.outline, eaves - 0.4, 0.36, -0.05, 0.04), TIMBER, seed, id, SURFACE.timber))
  const crisp = [createRoof(plan, eaves, { tiles, id })]

  if (CHIMNEYS.has(building.id)) {
    // Halfway up the slope behind the longest wall.
    const sides = raw.map((a, i) => ({ a, b: raw[(i + 1) % raw.length] }))
    const { a, b } = sides.reduce((best, side) => (side.a.distanceTo(side.b) > best.a.distanceTo(best.b) ? side : best))
    const along = b.clone().sub(a).normalize()
    const inward = new THREE.Vector2(-along.y, along.x)
    const spots = [1.6, 2.4, 3.2, 4].map((depth) => a.clone().lerp(b, 0.7).addScaledVector(inward, depth))
    const at = spots.reduce((best, p) => (roofRise(plan, p) > roofRise(plan, best) + 0.05 ? p : best))
    const rise = roofRise(plan, at)
    if (rise > 0.5) crisp.push(createChimney(at, eaves + rise - 0.9, eaves + rise + 1.35, along.angle(), id))
  }
  if (CROSSES.has(building.id)) {
    const peak = roof.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(roof.length)
    const top = eaves + roofRise(plan, peak)
    crisp.push(createCross(peak, top - 0.6, top, 0, id))
  }
  return { soft, crisp }
}

/** Every building on the map in one mesh, of which each can be left out. */
export function createBuildingParts(): Parts {
  const built = BUILDINGS.map((building, order) => buildOne(building, order))
  return joinParts(built.filter(({ soft }) => soft.length > 0).map(joined))
}

function joined(built: Built): THREE.BufferGeometry {
  const soft = mergeGeometries(built.soft)
  const creased = toCreasedNormals(soft, 0.62)
  const whole = mergeGeometries([creased, ...built.crisp])
  for (const part of [...built.soft, ...built.crisp, soft, creased]) part.dispose()
  return whole
}
