import * as THREE from 'three'
import { LANES_3D } from '../data/lanes'
import { ROADS } from '../data/roads'
import type { MapPoint, Road, RoadKind } from '../data/types'
import { bridgeHeight } from './bridges'
import { sampleGround } from './groundField'
import { mapOutline, pointInPolygon, toWorld } from './space'

/*
 * The roads of the 3D model: a tarred top just above the ground, kerbs along both sides, and painted lines. Footpaths
 * are paved. The flat 2D map draws its own roads and has none of this. All of it is one mesh.
 */

/** How long a stretch may be before it is split, so that it can follow a bridge and stop short of a junction. */
const STEP = 4

/** Height of each kind of surface over the ground, in world units. A busier road lies over a quieter one. */
const LIFT: Record<RoadKind, number> = { path: 0.024, service: 0.032, main: 0.04, highway: 0.048 }
const LINE_LIFT = 0.006
const KERB_HIGH = 0.075
/** Width of a kerb, in reference pixels. */
const KERB_WIDE = 1.3

const paint = (hex: string) => new THREE.Color(hex)
const TOP: Record<RoadKind, THREE.Color> = { path: paint('#c9b899'), service: paint('#7d818a'), main: paint('#646a74'), highway: paint('#565b66') }
const KERB = paint('#d9d4c6')
const WHITE = paint('#f1eee2')
const YELLOW = paint('#e6b84a')

const ALL: Road[] = [...ROADS, ...LANES_3D]
const EDGE = mapOutline()

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** The same line in short pieces, with a unit vector at each point that leads across it, mitred at the bends. */
function split(points: MapPoint[]) {
  const fine: MapPoint[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const pieces = Math.max(1, Math.ceil(gap(a, b) / STEP))
    for (let k = 1; k <= pieces; k++) fine.push([a[0] + ((b[0] - a[0]) * k) / pieces, a[1] + ((b[1] - a[1]) * k) / pieces])
  }
  const closed = gap(fine[0], fine[fine.length - 1]) < 0.5
  const normal = (a: MapPoint, b: MapPoint): MapPoint => {
    const length = gap(a, b) || 1
    return [(a[1] - b[1]) / length, (b[0] - a[0]) / length]
  }
  return fine.map((at, i): { at: MapPoint; across: MapPoint } => {
    const before = fine[i - 1] ?? (closed ? fine[fine.length - 2] : undefined)
    const after = fine[i + 1] ?? (closed ? fine[1] : undefined)
    const one = before ? normal(before, at) : normal(at, after!)
    const two = after ? normal(at, after) : one
    const sum: MapPoint = [one[0] + two[0], one[1] + two[1]]
    const length = Math.hypot(...sum) || 1
    const mitre: MapPoint = [sum[0] / length, sum[1] / length]
    const stretch = 1 / Math.max(0.5, mitre[0] * one[0] + mitre[1] * one[1])
    return { at, across: [mitre[0] * stretch, mitre[1] * stretch] }
  })
}

/** Whether a point is on the surface of a road other than the given one, where no kerb or line may go. */
function onAnother(p: MapPoint, own: Road) {
  return ALL.some((road) => {
    if (road === own || (own.kind !== 'path' && road.kind === 'path')) return false
    const reach = road.width / 2 + 0.3
    return road.points.slice(1).some((b, i) => {
      const a = road.points[i]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
      return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) < reach
    })
  })
}

class Surface {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []

  private point(at: MapPoint, lift: number): THREE.Vector3 {
    const [x, z] = toWorld(at)
    return new THREE.Vector3(x, lift + bridgeHeight(x, z), z)
  }

  private face(corners: THREE.Vector3[], out: THREE.Vector3, color: THREE.Color) {
    const facing = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0]))
    const ordered = facing.dot(out) < 0 ? [...corners].reverse() : corners
    for (let i = 1; i < ordered.length - 1; i++) {
      for (const p of [ordered[0], ordered[i], ordered[i + 1]]) {
        this.position.push(p.x, p.y, p.z)
        this.normal.push(out.x, out.y, out.z)
        this.color.push(color.r, color.g, color.b)
      }
    }
  }

  /** A flat four-cornered piece of road, given in reference pixels. */
  top(corners: MapPoint[], lift: number, color: THREE.Color) {
    this.face(corners.map((p) => this.point(p, lift)), new THREE.Vector3(0, 1, 0), color)
  }

  /** A round end, so that roads that meet leave no notch. */
  cap(centre: MapPoint, radius: number, lift: number, color: THREE.Color) {
    const sides = 12
    const ring = Array.from({ length: sides }, (_, i): MapPoint => {
      const a = (i / sides) * Math.PI * 2
      return [centre[0] + Math.cos(a) * radius, centre[1] + Math.sin(a) * radius]
    })
    this.top(ring, lift, color)
  }

  /** A low stone along one side: its top and both faces. */
  kerb(inner: [MapPoint, MapPoint], outer: [MapPoint, MapPoint], lift: number) {
    const [a, b] = inner.map((p) => this.point(p, lift + KERB_HIGH))
    const [c, d] = outer.map((p) => this.point(p, lift + KERB_HIGH))
    this.face([a, b, d, c], new THREE.Vector3(0, 1, 0), KERB)
    const out = c.clone().sub(a).setY(0).normalize()
    const down = (p: THREE.Vector3) => p.clone().setY(p.y - KERB_HIGH - lift)
    this.face([c, d, down(d), down(c)], out, KERB)
    this.face([a, b, down(b), down(a)], out.clone().negate(), KERB)
  }

  geometry() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    return geometry
  }
}

function build(surface: Surface, road: Road) {
  const line = split(road.points)
  const half = road.width / 2
  const lift = LIFT[road.kind]
  const top = TOP[road.kind]
  const beside = (i: number, off: number): MapPoint => [line[i].at[0] + line[i].across[0] * off, line[i].at[1] + line[i].across[1] * off]
  /** A strip along piece `i`, between two distances from the middle. */
  const strip = (i: number, from: number, to: number, at: number, color: THREE.Color) =>
    surface.top([beside(i - 1, from), beside(i, from), beside(i, to), beside(i - 1, to)], at, color)

  let walked = 0
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1].at, line[i].at]
    const middle: MapPoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    walked += gap(a, b)
    if (!pointInPolygon(...middle, EDGE)) continue
    const [x, z] = toWorld(middle)
    const bridged = bridgeHeight(x, z) > 0
    // A footpath over water is a plank bridge, which is its own surface.
    if (road.kind === 'path' && (bridged || sampleGround(...middle).water < 0)) continue
    strip(i, -half, half, lift, top)

    const paintAt = lift + LINE_LIFT
    const crossed = onAnother(middle, road)
    if (road.kind === 'highway' && !crossed) {
      for (const side of [-1, 1]) strip(i, side * (half - 1.6), side * (half - 0.8), paintAt, side < 0 ? YELLOW : WHITE)
      if (walked % 24 < 12) strip(i, -0.4, 0.4, paintAt, WHITE)
    }
    if (road.kind === 'main' && !crossed && walked % 16 < 8) strip(i, -0.35, 0.35, paintAt, WHITE)

    // Bridges have parapets of their own.
    if (road.kind === 'path' || bridged) continue
    for (const side of [-1, 1]) {
      const edge = beside(i, side * (half + KERB_WIDE / 2))
      const start = beside(i - 1, side * (half + KERB_WIDE / 2))
      const centre: MapPoint = [(edge[0] + start[0]) / 2, (edge[1] + start[1]) / 2]
      if (onAnother(centre, road) || sampleGround(...centre).building < 0) continue
      surface.kerb(
        [beside(i - 1, side * half), beside(i, side * half)],
        [beside(i - 1, side * (half + KERB_WIDE)), beside(i, side * (half + KERB_WIDE))],
        lift,
      )
    }
  }

  for (const end of [road.points[0], road.points[road.points.length - 1]]) {
    if (!pointInPolygon(...end, EDGE) || (road.kind === 'path' && sampleGround(...end).water < 0)) continue
    // Just under the strips, so that the two do not flicker where they overlap.
    surface.cap(end, half, lift - 0.002, top)
  }
}

export function createRoads() {
  const surface = new Surface()
  for (const road of ALL) build(surface, road)
  return surface.geometry()
}
