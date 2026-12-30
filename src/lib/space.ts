import type { MapPoint } from '../data/types'

/**
 * Top left corner of the modelled area, in reference pixels. The reference map starts at 0, 0; the model goes further
 * north, so that the whole sport field fits.
 */
export const MAP_X = 0
export const MAP_Y = -320
/** Size of the modelled area in reference pixels. The reference map itself is 2000 by 1509; the rest is to its east and north. */
export const MAP_W = 2980
export const MAP_H = 1829
/** World units per reference pixel. */
export const SCALE = 0.1
export const WORLD_W = MAP_W * SCALE
export const WORLD_D = MAP_H * SCALE
export const SLAB_HEIGHT = 7

/** A press on the model that travels further than this, in pixels, was a drag. */
export const DRAG_LIMIT = 6

/** Reference pixels to world x/z. North (map up) is -z. */
export function toWorld([x, y]: MapPoint): [x: number, z: number] {
  return [(x - MAP_X - MAP_W / 2) * SCALE, (y - MAP_Y - MAP_H / 2) * SCALE]
}

/** World x/z back to reference pixels. */
export function toMap(x: number, z: number): MapPoint {
  return [x / SCALE + MAP_X + MAP_W / 2, z / SCALE + MAP_Y + MAP_H / 2]
}

export function pointInPolygon(x: number, y: number, polygon: MapPoint[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Corner radius of the map slab, in reference pixels. */
const CORNER = 120

/** Edge of the map with its corners rounded off, clockwise from the top left. */
export function mapOutline(steps = 14): MapPoint[] {
  const centres: MapPoint[] = [
    [MAP_X + CORNER, MAP_Y + CORNER],
    [MAP_X + MAP_W - CORNER, MAP_Y + CORNER],
    [MAP_X + MAP_W - CORNER, MAP_Y + MAP_H - CORNER],
    [MAP_X + CORNER, MAP_Y + MAP_H - CORNER],
  ]
  return centres.flatMap(([cx, cy], corner) =>
    Array.from({ length: steps + 1 }, (_, i): MapPoint => {
      const a = Math.PI * (1 + corner / 2) + (Math.PI / 2) * (i / steps)
      return [cx + Math.cos(a) * CORNER, cy + Math.sin(a) * CORNER]
    }),
  )
}

/** Cuts a polygon off at the edge of the map (Sutherland-Hodgman; the outline is convex). */
export function clipToMap(polygon: MapPoint[]): MapPoint[] {
  const edge = mapOutline()
  if (polygon.every(([x, y]) => pointInPolygon(x, y, edge))) return polygon
  let points = polygon
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i]
    const b = edge[(i + 1) % edge.length]
    const inside = ([x, y]: MapPoint) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
    const next: MapPoint[] = []
    points.forEach((here, j) => {
      const prev = points[(j + points.length - 1) % points.length]
      const dHere = inside(here)
      const dPrev = inside(prev)
      if (dHere >= 0 !== dPrev >= 0) {
        const t = dPrev / (dPrev - dHere)
        next.push([prev[0] + (here[0] - prev[0]) * t, prev[1] + (here[1] - prev[1]) * t])
      }
      if (dHere >= 0) next.push(here)
    })
    points = next
  }
  // Drop slivers the cut leaves behind; they break the corner rounding.
  return points.filter((p, i) => {
    const q = points[(i + 1) % points.length]
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5
  })
}

/** Closed Catmull-Rom curve through the points, for shorelines. */
export function smoothLoop(points: MapPoint[], steps = 4): MapPoint[] {
  const n = points.length
  return points.flatMap((b, i) => {
    const a = points[(i + n - 1) % n]
    const c = points[(i + 1) % n]
    const d = points[(i + 2) % n]
    return Array.from({ length: steps }, (_, k): MapPoint => {
      const t = k / steps
      const at = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)
      return [at(0), at(1)]
    })
  })
}

/** Small seeded generator, so the set is dressed the same way on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Up to this width, in CSS pixels, panels come from below and drags are a finger's. */
export const PHONE_WIDTH = 720

/** Room a side panel and the buttons beside it take on the right, in CSS pixels. Matches --sheet-room in App.css. */
export const PANEL_ROOM = 460
