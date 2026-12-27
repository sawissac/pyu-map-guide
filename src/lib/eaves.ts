import type { MapPoint } from '../data/types'

/*
 * How far each roof stands out from its walls. Houses here stand so close together that full eaves would run into the
 * roof next door, so every side of a roof only goes as far as there is room for. Where walls all but touch, they move
 * back a little too. All in reference pixels, for outlines whose area is positive.
 */

/** Least room between two roofs. */
export const ROOF_GAP = 1.8
/** Least that a roof stands out from its walls. The boards under the eaves need this much to clear the wall. */
const LEAST_EAVES = 1.6
/** How far walls may already be inside each other on the map and still count as facing. */
const SUNK = 5
/** Rounds of moving roofs apart. A few are enough; the rest is for corners that meet at odd angles. */
const ROUNDS = 40

/** A building's outline, and how far each of its sides would like the roof to stand out. */
export type Plot = { points: MapPoint[]; eaves: number }
export type Fitted = { walls: MapPoint[]; roof: MapPoint[] }

const minus = (a: MapPoint, b: MapPoint): MapPoint => [a[0] - b[0], a[1] - b[1]]
const cross = (a: MapPoint, b: MapPoint) => a[0] * b[1] - a[1] * b[0]
const dot = (a: MapPoint, b: MapPoint) => a[0] * b[0] + a[1] * b[1]
const size = (a: MapPoint) => Math.hypot(a[0], a[1])

/** Unit vectors out of the building, one for each side. */
function outwards(points: MapPoint[]): MapPoint[] {
  return points.map((a, i) => {
    const run = minus(points[(i + 1) % points.length], a)
    const length = size(run) || 1
    return [run[1] / length, -run[0] / length]
  })
}

/** Moves each side outwards by its own distance, or inwards where that is negative. */
export function widen(points: MapPoint[], distances: number[]): MapPoint[] {
  const normals = outwards(points)
  return points.map((p, i) => {
    const j = (i + points.length - 1) % points.length
    const [m, n] = [normals[j], normals[i]]
    const [dm, dn] = [distances[j], distances[i]]
    const turn = cross(m, n)
    // Sides that nearly run on from each other hardly meet anywhere, so the corner goes straight out.
    const by: MapPoint =
      Math.abs(turn) < 0.3 && dot(m, n) > 0
        ? [((m[0] + n[0]) * (dm + dn)) / 4, ((m[1] + n[1]) * (dm + dn)) / 4]
        : [(dm * n[1] - dn * m[1]) / (turn || 1), (dn * m[0] - dm * n[0]) / (turn || 1)]
    // Very sharp corners would shoot far out.
    const most = Math.max(Math.abs(dm), Math.abs(dn)) * 1.9
    const shorten = Math.min(1, most / (size(by) || 1))
    return [p[0] + by[0] * shorten, p[1] + by[1] * shorten]
  })
}

type Box = { west: number; east: number; north: number; south: number }

function boxOf(points: MapPoint[]): Box {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return { west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...ys), south: Math.max(...ys) }
}

const near = (a: Box, b: Box, reach: number) =>
  a.west - b.east < reach && b.west - a.east < reach && a.north - b.south < reach && b.north - a.south < reach

/** Room in front of a side before it meets the other building, looking straight out. */
function roomAhead(a: MapPoint, b: MapPoint, out: MapPoint, other: MapPoint[]) {
  const length = size(minus(b, a))
  const along: MapPoint = [-out[1], out[0]]
  let room = Infinity
  other.forEach((p, i) => {
    const from = minus(p, a)
    const to = minus(other[(i + 1) % other.length], a)
    let [t0, d0, t1, d1] = [dot(from, along), dot(from, out), dot(to, along), dot(to, out)]
    if (t0 > t1) [t0, d0, t1, d1] = [t1, d1, t0, d0]
    // The part of the other wall that lies in front of this side.
    const start = Math.max(t0, 0)
    const end = Math.min(t1, length)
    if (end - start < 0.5) return
    const at = (t: number) => d0 + ((d1 - d0) * (t - t0)) / (t1 - t0)
    const nearest = Math.min(at(start), at(end))
    if (nearest > -SUNK) room = Math.min(room, nearest)
  })
  return room
}

function distanceTo(p: MapPoint, a: MapPoint, b: MapPoint) {
  const run = minus(b, a)
  const t = Math.min(1, Math.max(0, dot(minus(p, a), run) / (dot(run, run) || 1)))
  return size(minus(p, [a[0] + run[0] * t, a[1] + run[1] * t]))
}

/** Room between two outlines, or 0 where they cross. */
export function roomBetween(a: MapPoint[], b: MapPoint[]) {
  let room = Infinity
  a.forEach((p, i) => {
    const q = a[(i + 1) % a.length]
    b.forEach((r, j) => {
      const s = b[(j + 1) % b.length]
      const side = minus(q, p)
      const wall = minus(s, r)
      const apart = cross(side, minus(r, p)) * cross(side, minus(s, p)) > 0 || cross(wall, minus(p, r)) * cross(wall, minus(q, r)) > 0
      room = apart ? Math.min(room, distanceTo(p, r, s), distanceTo(q, r, s), distanceTo(r, p, q), distanceTo(s, p, q)) : 0
    })
  })
  return room
}

/** The direction from one outline to another in which they are farthest apart, and how far that is. */
function apart(a: MapPoint[], b: MapPoint[]) {
  let best = { out: [1, 0] as MapPoint, room: -Infinity }
  for (const out of [...outwards(a), ...outwards(b).map(([x, y]): MapPoint => [-x, -y])]) {
    const room = Math.min(...b.map((p) => dot(p, out))) - Math.max(...a.map((p) => dot(p, out)))
    if (room > best.room) best = { out, room }
  }
  return best
}

/** Fits walls and roofs to the room there is, so that no roof runs into another. */
export function fitRoofs(plots: Plot[]): Fitted[] {
  const boxes = plots.map(({ points }) => boxOf(points))
  const reach = (i: number, j: number) => (plots[i].eaves + plots[j].eaves) * 1.5 + ROOF_GAP
  const pairs = plots.flatMap((_, i) =>
    plots.flatMap((__, j): [number, number][] => (j > i && near(boxes[i], boxes[j], reach(i, j)) ? [[i, j]] : [])),
  )
  const distances = plots.map(({ points, eaves }) => points.map(() => eaves))

  // Sides that look straight at another building share the room between them.
  for (const [i, j] of pairs.flatMap(([i, j]) => [[i, j], [j, i]])) {
    const { points } = plots[i]
    outwards(points).forEach((out, k) => {
      const room = roomAhead(points[k], points[(k + 1) % points.length], out, plots[j].points)
      distances[i][k] = Math.min(distances[i][k], (room - ROOF_GAP) / 2)
    })
  }

  // What is left are corners that meet, which back off together.
  const roofs = plots.map(({ points }, i) => widen(points, distances[i]))
  for (let round = 0; round < ROUNDS; round++) {
    let settled = true
    for (const [i, j] of pairs) {
      if (roomBetween(roofs[i], roofs[j]) >= ROOF_GAP - 0.05) continue
      settled = false
      const { out, room } = apart(roofs[i], roofs[j])
      const step = Math.min(1, Math.max(0.1, (ROOF_GAP - room) / 2))
      for (const [k, way] of [[i, 1], [j, -1]]) {
        // Only the sides at the corner nearest the other roof.
        const reachOut = roofs[k].map((p) => dot(p, out) * way)
        const farthest = Math.max(...reachOut)
        const n = reachOut.length
        distances[k] = distances[k].map((distance, side) => {
          const touches = Math.max(reachOut[side], reachOut[(side + 1) % n]) > farthest - 0.2
          const facing = dot(outwards(plots[k].points)[side], out) * way
          return touches && facing > 0.35 ? distance - step : distance
        })
        roofs[k] = widen(plots[k].points, distances[k])
      }
    }
    if (settled) break
  }

  return plots.map(({ points }, i) => ({
    roof: roofs[i],
    walls: widen(points, distances[i].map((distance) => Math.min(0, distance - LEAST_EAVES))),
  }))
}

/** Drops corners that hardly turn and jogs too small to deserve a hip of their own. */
export function simplify(points: MapPoint[]): MapPoint[] {
  let out = points
  for (let changed = true; changed && out.length > 4; ) {
    changed = false
    for (let i = 0; i < out.length; i++) {
      const prev = out[(i + out.length - 1) % out.length]
      const next = out[(i + 1) % out.length]
      const chord = minus(next, prev)
      const off = Math.abs(cross(chord, minus(out[i], prev))) / (size(chord) || 1)
      if (off < 3.2 || size(minus(next, out[i])) < 1.2) {
        out = out.filter((_, j) => j !== i)
        changed = true
        break
      }
    }
  }
  return out
}
