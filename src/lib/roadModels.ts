import * as THREE from 'three'
import { ARENA, ARENA_OUTLINE } from '../data/campus'
import { LANES_3D } from '../data/lanes'
import { ROADS } from '../data/roads'
import type { MapPoint, Road, RoadKind } from '../data/types'
import { bridgeHeight } from './bridges'
import { sampleGround } from './groundField'
import { halfAt, Junctions, type Track } from './junctions'
import { onPlot } from './outlines'
import { mapOutline, pointInPolygon, toWorld } from './space'

/*
 * The roads of the 3D model: a tarred top just above the ground, kerbs along both sides, and painted lines. Footpaths
 * are paved. The kerbs follow the outline that all the roads have together, so they run on round every corner. The flat
 * 2D map draws its own roads and has none of this. All of it is one mesh.
 */

/** How long a stretch may be before it is split, so that it can follow a bridge and stop short of a junction. */
const STEP = 4
/** The same for a kerb. */
const KERB_STEP = 8

/** Height of each kind of surface over the ground, in world units. A busier road lies over a quieter one. */
const LIFT: Record<RoadKind, number> = { path: 0.024, service: 0.04, main: 0.04, highway: 0.048 }
const LINE_LIFT = 0.006
const KERB_HIGH = 0.075
/** Width of a kerb, in reference pixels, and how far it reaches in over the tar, to leave no gap. */
const KERB_WIDE = 1.3
const KERB_IN = 0.2

const paint = (hex: string) => new THREE.Color(hex)
const TOP: Record<RoadKind, THREE.Color> = { path: paint('#c9b899'), service: paint('#646a74'), main: paint('#646a74'), highway: paint('#565b66') }
const KERB = paint('#d9d4c6')
const WHITE = paint('#f1eee2')
const YELLOW = paint('#e6b84a')

const ALL: Road[] = [...ROADS, ...LANES_3D]
const EDGE = mapOutline()
/** The paving under the porch of the arena lies over the road. */
const [PAVING_FROM, PAVING_TO] = ARENA_OUTLINE.forecourt.map((p) => onPlot(ARENA, p))
const underPaving = ([x, y]: MapPoint) => x > PAVING_FROM[0] && x < PAVING_TO[0] && y > PAVING_FROM[1] && y < PAVING_TO[1]

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** A line with a unit vector at each point that leads across it, mitred at the bends. */
function withSides(line: MapPoint[]) {
  const closed = gap(line[0], line[line.length - 1]) < 0.5
  const normal = (a: MapPoint, b: MapPoint): MapPoint => {
    const length = gap(a, b) || 1
    return [(a[1] - b[1]) / length, (b[0] - a[0]) / length]
  }
  return line.map((at, i): { at: MapPoint; across: MapPoint } => {
    const before = line[i - 1] ?? (closed ? line[line.length - 2] : undefined)
    const after = line[i + 1] ?? (closed ? line[1] : undefined)
    const one = before ? normal(before, at) : normal(at, after!)
    const two = after ? normal(at, after) : one
    const sum: MapPoint = [one[0] + two[0], one[1] + two[1]]
    const length = Math.hypot(...sum) || 1
    const mitre: MapPoint = [sum[0] / length, sum[1] / length]
    const stretch = 1 / Math.max(0.5, mitre[0] * one[0] + mitre[1] * one[1])
    return { at, across: [mitre[0] * stretch, mitre[1] * stretch] }
  })
}

/** The same line in pieces of one length, which keeps the dashes on it even. */
function evenly(points: MapPoint[]): MapPoint[] {
  const long = points.reduce((sum, p, i) => sum + (i === 0 ? 0 : gap(points[i - 1], p)), 0)
  const count = Math.max(1, Math.round(long / STEP))
  const even: MapPoint[] = [points[0]]
  let walked = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const length = gap(a, b)
    while (even.length < count && (even.length * long) / count <= walked + length) {
      const t = ((even.length * long) / count - walked) / length
      even.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
    walked += length
  }
  return [...even, points[points.length - 1]]
}

/** The same line, with its long pieces split. */
function split(line: MapPoint[], step: number): MapPoint[] {
  return line.flatMap((b, i) => {
    if (i === 0) return [b]
    const a = line[i - 1]
    const pieces = Math.max(1, Math.ceil(gap(a, b) / step))
    return Array.from({ length: pieces }, (_, k): MapPoint => [a[0] + ((b[0] - a[0]) * (k + 1)) / pieces, a[1] + ((b[1] - a[1]) * (k + 1)) / pieces])
  })
}

/** The kerbs along the outline of all the roads together. */
function buildKerbs(surface: Surface, edges: MapPoint[][], tracks: Track[]) {
  // Roads that stop at a car park lead into it.
  const open = tracks.flatMap(({ ends }) => ends.filter(({ at, on }) => !on && sampleGround(...at).paved < 0.4))
  for (const edge of edges) {
    const line = withSides(split(edge, KERB_STEP))
    // The tar is on the right of the outline as it runs, and `across` points to it.
    const beside = (i: number, off: number): MapPoint => [line[i].at[0] - line[i].across[0] * off, line[i].at[1] - line[i].across[1] * off]
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [beside(i - 1, KERB_WIDE), beside(i, KERB_WIDE)]
      const middle: MapPoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      // Bridges have parapets of their own.
      if (!pointInPolygon(...middle, EDGE) || sampleGround(...middle).building < 0 || bridgeHeight(...toWorld(line[i].at)) > 0 || bridgeHeight(...toWorld(line[i - 1].at)) > 0) continue
      if (underPaving(middle) || open.some(({ at, half }) => gap(at, middle) < half + KERB_WIDE)) continue
      surface.kerb([beside(i - 1, -KERB_IN), beside(i, -KERB_IN)], [a, b], LIFT.main)
    }
  }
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

  /** A flat piece of road, given in reference pixels. */
  top(corners: MapPoint[], lift: number, color: THREE.Color) {
    this.face(corners.map((p) => this.point(p, lift)), new THREE.Vector3(0, 1, 0), color)
  }

  /** The same on the ground, going under any bridge. */
  low(corners: MapPoint[], lift: number, color: THREE.Color) {
    const flat = corners.map((p) => {
      const [x, z] = toWorld(p)
      return new THREE.Vector3(x, lift, z)
    })
    this.face(flat, new THREE.Vector3(0, 1, 0), color)
  }

  /** A round end, so that roads that meet leave no notch. */
  cap(centre: MapPoint, radius: number, lift: number, color: THREE.Color) {
    const sides = 28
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

function build(surface: Surface, track: Track, junctions: Junctions) {
  const { road, ends } = track
  const line = withSides(evenly(road.points))
  const piece = track.long / (line.length - 1)
  const lift = LIFT[road.kind]
  const top = TOP[road.kind]
  const beside = (i: number, off: number): MapPoint => [line[i].at[0] + line[i].across[0] * off, line[i].at[1] + line[i].across[1] * off]
  /** A strip along piece `i`, between two distances from the middle. */
  const strip = (i: number, from: number, to: number, at: number, color: THREE.Color) =>
    surface.top([beside(i - 1, from), beside(i, from), beside(i, to), beside(i - 1, to)], at, color)

  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1].at, line[i].at]
    const middle: MapPoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    if (!pointInPolygon(...middle, EDGE)) continue
    // A footpath over water is a plank bridge, which is its own surface.
    if (road.kind === 'path' && (bridgeHeight(...toWorld(middle)) > 0 || sampleGround(...middle).water < 0)) continue
    const [h0, h1] = [halfAt(track, (i - 1) * piece), halfAt(track, i * piece)]
    const half = (h0 + h1) / 2
    surface.top([beside(i - 1, -h0), beside(i, -h1), beside(i, h1), beside(i - 1, h0)], lift, top)

    // No lines where another road crosses.
    if (road.kind === 'path' || road.kind === 'service' || junctions.near(middle).some((near) => near.track.road !== road && near.off < 0.3)) continue
    const paintAt = lift + LINE_LIFT
    if (road.kind === 'highway') {
      for (const side of [-1, 1]) strip(i, side * (half - 1.6), side * (half - 0.8), paintAt, side < 0 ? YELLOW : WHITE)
      if (i % 6 < 3) strip(i, -0.4, 0.4, paintAt, WHITE)
    } else if (i % 4 < 2) strip(i, -0.35, 0.35, paintAt, WHITE)
  }

  for (const { at, half, on } of ends) {
    if (!pointInPolygon(...at, EDGE) || (road.kind === 'path' && sampleGround(...at).water < 0)) continue
    // A round end not as wide as the road it stops on, so that it does not bulge out of the far side.
    const radius = on ? Math.min(half, on.track.road.width / 2) - 1 : half
    // Just under the strips, so that the two do not flicker where they overlap.
    surface.cap(at, radius, lift - 0.002, top)
  }
}

export function createRoads() {
  const surface = new Surface()
  const junctions = new Junctions(ALL.filter(({ kind }) => kind !== 'path'))
  const paths = new Junctions(ALL.filter(({ kind }) => kind === 'path'))
  for (const track of [...paths.tracks, ...junctions.tracks]) build(surface, track, junctions)
  const { edges, corners } = junctions.trace()
  for (const corner of corners) if (pointInPolygon(...corner[0], EDGE)) surface.low(corner, LIFT.main - 0.001, TOP.main)
  buildKerbs(surface, edges, junctions.tracks)
  return surface.geometry()
}
