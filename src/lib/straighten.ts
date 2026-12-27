import type { MapPoint } from '../data/types'
import { pointInPolygon } from './space'

/*
 * Plain outlines for buildings. A footprint traced from a map has a jog for every porch and stair, and a hipped roof
 * over it grows a little roof of its own at each one. Here jogs, notches and cut corners are filled in, so that a
 * building keeps its main wings and gets one calm roof. An outline only ever grows, so it still covers the building.
 */

/** Deepest jog that is filled in, in reference pixels, and as a share of the building's size. */
const DEEPEST = 34
const DEEPEST_SHARE = 0.24
/** Most that filling in may add to a building's area. */
const MOST_ADDED = 0.3
/** Dents up to this deep, in reference pixels, are always filled in. */
const SHALLOW = 4
/** Dents between walls shorter than this are too, whichever way the new wall runs. */
const SMALL = 24
/** Most a wall may turn when a dent beside it is filled in. In radians. */
const ASKEW = 0.1
/** Things this close to a building already touch it, in reference pixels, and do not hold it back. */
const TOUCHING = 4
/** Walls this close to a right angle are made square. In radians. */
const NEARLY_SQUARE = 0.24
/** Farthest that squaring up may move a corner, in reference pixels. */
const FARTHEST_CORNER = 22
/** Walls that differ in direction by less than this count as parallel. In radians. */
const PARALLEL = 0.5

const minus = (a: MapPoint, b: MapPoint): MapPoint => [a[0] - b[0], a[1] - b[1]]
const cross = (a: MapPoint, b: MapPoint) => a[0] * b[1] - a[1] * b[0]
const dot = (a: MapPoint, b: MapPoint) => a[0] * b[0] + a[1] * b[1]
const size = (a: MapPoint) => Math.hypot(a[0], a[1])

function areaOf(points: MapPoint[]) {
  return points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0) / 2
}

/** Where the lines through a, b and c, d meet. */
function meeting(a: MapPoint, b: MapPoint, c: MapPoint, d: MapPoint): MapPoint | null {
  const u = minus(b, a)
  const v = minus(d, c)
  const turn = cross(u, v)
  if (Math.abs(turn) < 0.17 * size(u) * size(v)) return null
  const t = cross(minus(c, a), v) / turn
  return [a[0] + u[0] * t, a[1] + u[1] * t]
}

function crosses(a: MapPoint, b: MapPoint, c: MapPoint, d: MapPoint) {
  const side = (p: MapPoint, q: MapPoint, r: MapPoint) => cross(minus(q, p), minus(r, p)) > 0
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)
}

function isSimple(points: MapPoint[]) {
  const n = points.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (crosses(points[i], points[i + 1], points[j], points[(j + 1) % n])) return false
    }
  }
  return true
}

/** Every way to fill in one jog, notch or cut corner. `points` run so that their area is positive. */
function fillings(points: MapPoint[], deepest: number): MapPoint[][] {
  const n = points.length
  const at = (i: number) => points[(i + n * 2) % n]
  const turnAt = (i: number) => cross(minus(at(i), at(i - 1)), minus(at(i + 1), at(i)))
  /** The outline with `count` corners from `i` on replaced. */
  const replaced = (i: number, count: number, by: MapPoint[]) => [
    ...by,
    ...Array.from({ length: n - count }, (_, k) => at(i + count + k)),
  ]
  const found: MapPoint[][] = []

  for (let i = 0; i < n; i++) {
    const [a, b, c, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2), at(i + 3)]

    // A dent: straight across it, unless that would set the wall askew.
    if (turnAt(i) <= 0) {
      const over = minus(c, a)
      const longer = size(minus(b, a)) > size(minus(c, b)) ? minus(b, a) : minus(c, b)
      const askew = Math.abs(cross(over, longer)) / (size(over) * size(longer) || 1)
      const depth = Math.abs(cross(over, minus(b, a))) / (size(over) || 1)
      if (depth <= SHALLOW || (depth <= deepest && (askew < ASKEW || size(longer) < SMALL))) found.push(replaced(i, 1, []))
    }

    // A cut corner: the walls beside it run on until they meet.
    if (n > 4 && turnAt(i) > 0 && turnAt(i + 1) > 0) {
      const p = meeting(a, b, d, c)
      const wall = minus(c, b)
      if (p && dot(minus(p, b), minus(b, a)) > 0 && dot(minus(p, c), minus(c, d)) > 0) {
        if (Math.abs(cross(wall, minus(p, b))) / size(wall) <= deepest) found.push(replaced(i, 2, [p]))
      }
    }

    // A step from an outer wall to one set back from it: the outer wall runs on in front of the other.
    if (n > 5 && size(minus(c, b)) <= deepest && turnAt(i) * turnAt(i + 1) < 0) {
      const outerFirst = turnAt(i) > 0
      const outer = outerFirst ? minus(b, a) : minus(d, c)
      const inner = outerFirst ? minus(d, c) : minus(b, a)
      if (Math.abs(Math.atan2(cross(outer, inner), dot(outer, inner))) > PARALLEL) continue
      const p = outerFirst ? meeting(a, b, d, e) : meeting(d, c, at(i - 2), a)
      if (!p) continue
      if (outerFirst && dot(minus(p, b), outer) > 0) found.push(replaced(i, 3, [p]))
      if (!outerFirst && dot(minus(p, c), outer) < 0) found.push(replaced(i - 1, 3, [p]))
    }
  }
  return found
}

/** The points close enough to a building for its outline to reach them. */
function nearby(points: MapPoint[], footprint: MapPoint[]) {
  const reach = DEEPEST * 1.5
  const xs = footprint.map((p) => p[0])
  const ys = footprint.map((p) => p[1])
  const [west, east, north, south] = [Math.min(...xs) - reach, Math.max(...xs) + reach, Math.min(...ys) - reach, Math.max(...ys) + reach]
  return points.filter(([x, y]) => x > west && x < east && y > north && y < south && !within([x, y], footprint, TOUCHING))
}

/** Whether a point is inside an outline, or no farther than `slack` outside it. */
function within(p: MapPoint, outline: MapPoint[], slack: number) {
  if (pointInPolygon(p[0], p[1], outline)) return true
  return outline.some((a, i) => {
    const wall = minus(outline[(i + 1) % outline.length], a)
    const t = Math.min(1, Math.max(0, dot(minus(p, a), wall) / (dot(wall, wall) || 1)))
    return size(minus(p, [a[0] + wall[0] * t, a[1] + wall[1] * t])) < slack
  })
}

/** Whether every corner of the building is still under the outline, give or take a pixel or two. */
const covers = (outline: MapPoint[], footprint: MapPoint[]) => footprint.every((p) => within(p, outline, 2))

/** Number of corners sharper than about 55 degrees, which would make a spike of a roof. */
function spikes(points: MapPoint[]) {
  return points.filter((p, i) => {
    const back = minus(points[(i + points.length - 1) % points.length], p)
    const on = minus(points[(i + 1) % points.length], p)
    return dot(back, on) > 0.57 * size(back) * size(on)
  }).length
}

type Wall = { angle: number; middle: MapPoint; length: number }

/**
 * Turns walls that are nearly square with each other until they are, longest wall first. A building with bent wings
 * gets one direction for each. Returns null where the walls no longer make a sound outline.
 */
function squared(points: MapPoint[]): MapPoint[] | null {
  const walls = points.map((a, i): Wall & { set: boolean } => {
    const b = points[(i + 1) % points.length]
    const run = minus(b, a)
    return { angle: Math.atan2(run[1], run[0]), middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], length: size(run), set: false }
  })
  for (const lead of [...walls].sort((a, b) => b.length - a.length)) {
    if (lead.set) continue
    for (const wall of walls) {
      if (wall.set) continue
      const quarters = (wall.angle - lead.angle) / (Math.PI / 2)
      if (Math.abs(quarters - Math.round(quarters)) * (Math.PI / 2) > NEARLY_SQUARE) continue
      wall.angle = lead.angle + (Math.round(quarters) * Math.PI) / 2
      wall.set = true
    }
  }

  // Neighbours that now run the same way become one wall, as far out as the outer of the two.
  const kept: Wall[] = []
  for (const wall of walls) {
    const last = kept[kept.length - 1]
    if (last && sameWay(last, wall)) kept[kept.length - 1] = joined(last, wall)
    else kept.push(wall)
  }
  if (kept.length > 3 && sameWay(kept[kept.length - 1], kept[0])) kept[0] = joined(kept.pop() as Wall, kept[0])
  if (kept.length < 3) return null

  const ahead = ({ angle, middle }: Wall): MapPoint => [middle[0] + Math.cos(angle), middle[1] + Math.sin(angle)]
  const out: MapPoint[] = []
  for (let i = 0; i < kept.length; i++) {
    const before = kept[(i + kept.length - 1) % kept.length]
    const p = meeting(before.middle, ahead(before), kept[i].middle, ahead(kept[i]))
    if (!p || Math.min(...points.map((q) => size(minus(p, q)))) > FARTHEST_CORNER) return null
    out.push(p)
  }
  return areaOf(out) > 0 && isSimple(out) ? out : null
}

const sameWay = (a: Wall, b: Wall) => Math.cos(a.angle - b.angle) > 0.995

function joined(a: Wall, b: Wall): Wall {
  const longer = a.length > b.length ? a : b
  const outward: MapPoint = [Math.sin(longer.angle), -Math.cos(longer.angle)]
  const middle = dot(a.middle, outward) > dot(b.middle, outward) ? a.middle : b.middle
  return { angle: longer.angle, middle, length: a.length + b.length }
}

/** A building's outline with its small jogs filled in and its walls squared up. It never grows over the points in `keepClear`. */
export function straighten(footprint: MapPoint[], keepClear: MapPoint[]): MapPoint[] {
  let points = areaOf(footprint) < 0 ? [...footprint].reverse() : footprint
  const start = areaOf(points)
  const deepest = Math.min(DEEPEST, Math.sqrt(start) * DEEPEST_SHARE)
  const near = nearby(keepClear, footprint)
  for (;;) {
    const area = areaOf(points)
    const sharp = spikes(points)
    let best: MapPoint[] | null = null
    let least = start * (1 + MOST_ADDED)
    for (const next of fillings(points, deepest)) {
      const grown = areaOf(next)
      if (next.length > 2 && grown >= area - 1e-6 && grown < least && spikes(next) <= sharp && isSimple(next) && covers(next, footprint) && !near.some((p) => pointInPolygon(p[0], p[1], next))) {
        best = next
        least = grown
      }
    }
    if (!best) break
    points = best
  }
  const square = squared(points)
  return square && !near.some((p) => pointInPolygon(p[0], p[1], square)) ? square : points
}
