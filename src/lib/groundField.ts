import * as THREE from 'three'
import { BUILDINGS } from '../data/buildings'
import { CAR_PARKS, COURTS, PONDS, TRACK } from '../data/campus'
import { PARKING_LOTS } from '../data/groundMarks'
import { ROADS, WATERWAYS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { MAP_H, MAP_W, MAP_X, MAP_Y, SCALE, pointInPolygon, smoothLoop } from './space'

/**
 * Signed distances (world units, negative inside) from every ground feature,
 * baked once into a texture. The ground shader turns them into embossed clay
 * edges that stay crisp at any zoom, and scatter code uses them to stay clear
 * of roads, water and buildings.
 */
const COLS = Math.round(MAP_W * 0.7)
const ROWS = Math.round((COLS * MAP_H) / MAP_W)
const STEP = MAP_W / COLS
const PAD = 34
const FAR = 4

const ROAD = 0
const LANE = 1
const WATER = 2
const BUILDING = 3
const CHANNELS = 4

const field = new Float32Array(COLS * ROWS * CHANNELS).fill(FAR)
const parking = new Float32Array(COLS * ROWS).fill(FAR)
/** Car parks and sports ground. Only used to keep trees off them; GroundPaint draws them. */
const paved = new Float32Array(COLS * ROWS).fill(FAR)

function eachTexel(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  visit: (index: number, x: number, y: number) => void,
) {
  const c0 = Math.max(0, Math.floor((minX - MAP_X - PAD) / STEP))
  const c1 = Math.min(COLS - 1, Math.ceil((maxX - MAP_X + PAD) / STEP))
  const r0 = Math.max(0, Math.floor((minY - MAP_Y - PAD) / STEP))
  const r1 = Math.min(ROWS - 1, Math.ceil((maxY - MAP_Y + PAD) / STEP))
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) visit(r * COLS + c, MAP_X + (c + 0.5) * STEP, MAP_Y + (r + 0.5) * STEP)
  }
}

function segmentDistance(px: number, py: number, a: MapPoint, b: MapPoint) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lengthSq = dx * dx + dy * dy || 1
  const t = Math.min(1, Math.max(0, ((px - a[0]) * dx + (py - a[1]) * dy) / lengthSq))
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t)
}

function bakeLine(points: MapPoint[], width: number, channel: number) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    eachTexel(
      Math.min(a[0], b[0]) - width,
      Math.min(a[1], b[1]) - width,
      Math.max(a[0], b[0]) + width,
      Math.max(a[1], b[1]) + width,
      (index, x, y) => {
        const d = (segmentDistance(x, y, a, b) - width / 2) * SCALE
        const slot = index * CHANNELS + channel
        if (d < field[slot]) field[slot] = d
      },
    )
  }
}

function bakePolygon(points: MapPoint[], write: (index: number, distance: number) => void) {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  eachTexel(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (index, x, y) => {
    let d = Infinity
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      d = Math.min(d, segmentDistance(x, y, points[j], points[i]))
    }
    write(index, (pointInPolygon(x, y, points) ? -d : d) * SCALE)
  })
}

for (const road of ROADS) {
  bakeLine(road.points, road.width, road.kind === 'service' || road.kind === 'path' ? LANE : ROAD)
}
for (const water of WATERWAYS) bakeLine(water.points, water.width, WATER)
for (const pond of PONDS) {
  bakePolygon(smoothLoop(pond.points), (index, d) => {
    const slot = index * CHANNELS + WATER
    if (d < field[slot]) field[slot] = d
  })
}
for (const building of BUILDINGS) {
  bakePolygon(building.points, (index, d) => {
    const slot = index * CHANNELS + BUILDING
    if (d < field[slot]) field[slot] = d
  })
}
for (const lot of PARKING_LOTS) {
  bakePolygon(lot, (index, d) => {
    if (d < parking[index]) parking[index] = d
  })
}

const box = (x: number, y: number, w: number, h: number): MapPoint[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const trackReach = TRACK.halfStraight + TRACK.halfWidth
for (const area of [
  ...CAR_PARKS.map((lot) => lot.points),
  ...COURTS.map((court) => box(...court.corner, ...court.size)),
  box(TRACK.centre[0] - TRACK.halfWidth, TRACK.centre[1] - trackReach, TRACK.halfWidth * 2, trackReach * 2),
]) {
  bakePolygon(area, (index, d) => {
    if (d < paved[index]) paved[index] = d
  })
}

export type GroundSample = { road: number; water: number; building: number; parking: number; paved: number }

/** Distances at a reference-pixel position. Roads and lanes are merged. */
export function sampleGround(x: number, y: number): GroundSample {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor((x - MAP_X) / STEP)))
  const r = Math.min(ROWS - 1, Math.max(0, Math.floor((y - MAP_Y) / STEP)))
  const index = r * COLS + c
  const slot = index * CHANNELS
  return {
    road: Math.min(field[slot + ROAD], field[slot + LANE]),
    water: field[slot + WATER],
    building: field[slot + BUILDING],
    parking: parking[index],
    paved: paved[index],
  }
}

function toTexture(source: Float32Array, format: THREE.PixelFormat) {
  const half = new Uint16Array(source.length)
  for (let i = 0; i < source.length; i++) half[i] = THREE.DataUtils.toHalfFloat(source[i])
  const texture = new THREE.DataTexture(half, COLS, ROWS, format, THREE.HalfFloatType)
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export const groundFieldTexture = toTexture(field, THREE.RGBAFormat)
export const parkingFieldTexture = toTexture(parking, THREE.RedFormat)
