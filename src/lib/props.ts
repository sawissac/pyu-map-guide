import * as THREE from 'three'
import type { MapPoint } from '../data/types'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { ROADS } from '../data/roads'
import { mulberry32, toWorld, mapOutline, pointInPolygon } from './space'

/** A lump of clay: a sphere pushed around by a few low-frequency waves. */
function lump(radius: number, detail: number, seed: number, wobble = 0.16): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(radius, detail)
  ico.deleteAttribute('uv')
  ico.deleteAttribute('normal')
  const geometry = mergeVertices(ico, 1e-3)
  const position = geometry.getAttribute('position')
  const v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i)
    const n = v.clone().normalize()
    const push =
      Math.sin(n.x * 3.1 + seed) * Math.cos(n.y * 2.7 - seed * 1.3) +
      0.6 * Math.sin(n.z * 4.3 + seed * 2.1 + n.x * 2)
    v.multiplyScalar(1 + push * wobble)
    position.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

export function createCloudGeometry(seed: number): THREE.BufferGeometry {
  const random = mulberry32(seed)
  const puffs: THREE.BufferGeometry[] = []
  const count = 6
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5
    const radius = 3.1 * (1 - Math.abs(t) * 1.05) + 0.9 + random() * 0.7
    puffs.push(
      lump(radius, 3, random() * 10, 0.09)
        .scale(1, 0.74, 0.9)
        .translate(t * 14, random() * 1.1, (random() - 0.5) * 2.6),
    )
  }
  return mergeGeometries(puffs)
}

/** How far inside the map's edge a car turns round, in reference pixels: its half length, its lane and a little over. */
const EDGE_ROOM = 14

/** On the map, and far enough from its edge for a car. */
function roomFor([x, y]: MapPoint, edge: MapPoint[]) {
  if (!pointInPolygon(x, y, edge)) return false
  return edge.every((a, i) => {
    const b = edge[(i + 1) % edge.length]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) >= EDGE_ROOM
  })
}

/** The longest stretch of a line that keeps its cars on the map. */
function onMap(line: MapPoint[]): MapPoint[] {
  const edge = mapOutline()
  /** Where the line between a point with room and one without runs out of it. */
  const cut = (inner: MapPoint, outer: MapPoint): MapPoint => {
    let [from, to] = [inner, outer]
    for (let i = 0; i < 20; i++) {
      const middle: MapPoint = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
      if (roomFor(middle, edge)) from = middle
      else to = middle
    }
    return from
  }
  const runs: MapPoint[][] = [[]]
  line.forEach((point, i) => {
    const before = line[i - 1]
    const here = roomFor(point, edge)
    const was = before !== undefined && roomFor(before, edge)
    if (here && before && !was) runs.push([cut(point, before)])
    if (here) runs[runs.length - 1].push(point)
    else if (was) runs[runs.length - 1].push(cut(before, point))
  })
  const long = (run: MapPoint[]) => run.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]) : 0), 0)
  return runs.reduce((best, run) => (long(run) > long(best) ? run : best))
}

/** Joined centrelines that cars drive back and forth on, in world units. */
export function createDriveRoutes(): THREE.CurvePath<THREE.Vector3>[] {
  const ids = [
    'loop-north',
    'loop-south',
    'avenue-west',
    'avenue-east',
    'west-gate',
    'west-row',
    'hwy-132-w',
    'hwy-132-w',
    'hwy-132-e',
    'hwy-132-e',
    'loop-west',
    'hall-loop',
  ]
  return ids.map((id) => {
    const road = ROADS.find((r) => r.id === id)
    if (!road) throw new Error(`No road called ${id}`)
    const path = new THREE.CurvePath<THREE.Vector3>()
    const points = onMap(road.points).map((p) => {
      const [x, z] = toWorld(p)
      return new THREE.Vector3(x, 0, z)
    })
    for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]))
    return path
  })
}
