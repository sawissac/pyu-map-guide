import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { LANDMARKS } from '../data/campus'
import type { MapPoint } from '../data/types'
import { joinParts, type Parts } from './culling'
import { CORNER, DOORS, WINDOW_PITCH, type Door } from './entrances'
import { PHOTO_MODELS } from './photoModels'
import { BUILDINGS, isTiled, type PlainBuilding } from './plainBuildings'
import { SURFACE, createRoof, roofPlan, roofRise } from './roofGeometry'
import { SCALE, clipToMap, mulberry32, toWorld } from './space'

const STOREY = 1.12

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
  return {
    outline: roundCorners(toShape(footprint), CORNER),
    eaves: toShape(building.roofPoints),
    height: building.height * SCALE,
    tiled: isTiled(building),
  }
}

const eavesOf = (height: number) => height - 0.2

/** Height of a building's top over a point on the map, in world units. */
export function roofTop(building: PlainBuilding, at: MapPoint): number {
  const model = PHOTO_MODELS.get(building.id)
  if (model) return model.top(at)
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

const FRAME = new THREE.Color('#efe4cf')
const DOOR = new THREE.Color('#7d4a2b')
const DOOR_SEAM = new THREE.Color('#4c2c19')
const BRASS = new THREE.Color('#d9a94a')
const STEP = new THREE.Color('#b9b1a2')

/** A door in its frame, with a step before it and a small roof above. Campus buildings have wide ones, with two leaves. */
function createDoor({ at, along, out }: Door, height: number, seed: number, id: number): THREE.BufferGeometry[] {
  const wide = id !== NOT_CAMPUS
  const high = Math.min(0.96, height * 0.66)
  const width = wide ? 1.0 : 0.78
  const [x, z] = toWorld(at)
  const stand = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(along[0], 0, along[1]),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(out[0], 0, out[1]),
  )
  // The basis has to be right-handed, or the faces turn inside out.
  if (stand.determinant() < 0) stand.scale(new THREE.Vector3(-1, 1, 1))
  stand.setPosition(x, 0, z)
  /** A block standing on `y`, from the wall out to `reach`. */
  const part = (across: number, y: number, w: number, h: number, reach: number, color: THREE.Color) =>
    paint(new THREE.BoxGeometry(w, h, reach + 0.1).translate(across, y + h / 2, (reach - 0.1) / 2).applyMatrix4(stand), color, seed, id)
  return [
    part(0, 0, width + 0.12, high + 0.08, 0.2, FRAME),
    part(0, 0.08, width - 0.1, high - 0.08, 0.225, DOOR),
    ...(wide ? [part(0, 0.08, 0.035, high - 0.08, 0.235, DOOR_SEAM)] : []),
    ...(wide ? [-0.09, 0.09] : [width * 0.28]).map((across) => part(across, high * 0.44, 0.04, 0.13, 0.26, BRASS)),
    part(0, 0, width + 0.3, 0.08, 0.52, STEP),
    part(0, high + 0.08, width + 0.36, 0.07, 0.5, TIMBER),
  ]
}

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
  const { outline, eaves: roof, height, tiled } = shell
  const landmark = LANDMARKS[id]
  const model = PHOTO_MODELS.get(building.id)
  if (model) return { soft: [], crisp: [model.create(landmark ? new THREE.Color(landmark.roofColor) : SLATE, id)] }
  const tone = TONES[building.tone].clone().multiplyScalar(0.9 + random() * 0.16)
  const soft = [
    paint(slab(outline, -0.05, 0.42, 0.16, 0.1), tone.clone().multiplyScalar(0.6), seed, id),
    paint(walls(outline, height - 0.2, seed, id), tone, seed, id),
    ...DOORS.filter((door) => door.building === building.id).flatMap((door) => createDoor(door, height, seed, id)),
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
  return { soft, crisp }
}

/** Every building on the map in one mesh, of which each can be left out. */
export function createBuildingParts(): Parts {
  const built = BUILDINGS.map((building, order) => buildOne(building, order))
  return joinParts(built.filter(({ soft, crisp }) => soft.length + crisp.length > 0).map(joined), true)
}

/** One building by itself, or null when it is not on the map. */
export function createBuildingModel(id: string): THREE.BufferGeometry | null {
  const order = BUILDINGS.findIndex((b) => b.id === id)
  if (order < 0) return null
  const built = buildOne(BUILDINGS[order], order)
  return built.soft.length + built.crisp.length > 0 ? joined(built) : null
}

function joined(built: Built): THREE.BufferGeometry {
  if (built.soft.length === 0) return mergeGeometries(built.crisp)
  const soft = mergeGeometries(built.soft)
  const creased = toCreasedNormals(soft, 0.62)
  const whole = mergeGeometries([creased, ...built.crisp])
  for (const part of [...built.soft, ...built.crisp, soft, creased]) part.dispose()
  return whole
}
