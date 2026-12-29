import type { MapPoint, Road } from '../data/types'
import { nearestOn } from './smoothRoads'

/*
 * Tarred roads that meet are one surface. This works out the outline they have together: the edges of all of them, with
 * every corner between two roads rounded off. At any spot it takes the distance to the edge of each road near by, and
 * blends the two nearest where they come together at an angle. The outline is where the blend is zero, followed over a
 * fine grid. All lengths are in reference pixels.
 */

/** How far along both edges a rounded corner runs. */
const CORNER = 14
/** Where two roads run together or part at a small angle, the tip of grass between them is rounded with this. */
const TIP = 7
/** Over this length a road that runs on as a narrower one closes up to its width. */
const TAPER = 26
/** Size of the squares the outline is followed over. */
const CELL = 2
/** Pieces of road are looked up by squares of this size. */
const BUCKET = 24
/** Longest piece of road kept as one. */
const PIECE = 16
/** Furthest the outline may be from the middle of a straight line between its points. */
const FLAT = 0.04

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

type End = {
  at: MapPoint
  half: number
  /** The road that this one stops on, and the side of it that this one is on. */
  on: { track: Track; side: number } | null
  /** The road that it carries on as. */
  next: Track | null
}

export type Track = {
  road: Road
  long: number
  /** The first and the last end. */
  ends: [End, End]
}

type Piece = { track: Track; a: MapPoint; b: MapPoint; /** Distance from the start of the road to `a`. */ from: number; length: number }

/** How a spot lies to one road: how far outside its edge, the way out from its middle, and which side it is on. */
type Near = { track: Track; off: number; x: number; y: number; side: number; along: number }

/** Half the width of a road at a distance from its start. */
export function halfAt({ road, long, ends }: Track, along: number) {
  const full = road.width / 2
  const from = (end: End, far: number) => end.half + ((full - end.half) * far) / TAPER
  return Math.min(full, from(ends[0], along), from(ends[1], long - along))
}

const sideOf = (p: MapPoint, a: MapPoint, b: MapPoint) => Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) || 1

/** The point at a distance from one end of a line. */
function pointAt(points: MapPoint[], distance: number): MapPoint {
  let left = distance
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const length = gap(a, b)
    if (left <= length) return [a[0] + ((b[0] - a[0]) * left) / length, a[1] + ((b[1] - a[1]) * left) / length]
    left -= length
  }
  return points[points.length - 1]
}

function endOf(track: Track, last: boolean, tracks: Track[]): End {
  const { road, long } = track
  const points = last ? [...road.points].reverse() : road.points
  const at = points[0]
  const inner = pointAt(points, Math.min(12, long / 2))
  const [x, y] = [(inner[0] - at[0]) / (gap(at, inner) || 1), (inner[1] - at[1]) / (gap(at, inner) || 1)]
  let half = road.width / 2
  let on: End['on'] = null
  let next: End['next'] = null
  for (const other of tracks) {
    if (other === track) continue
    const line = other.road.points
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      if (gap(at, nearestOn(at, a, b)) > 1.5) continue
      const length = gap(a, b) || 1
      // It carries on along the other road, which may be narrower.
      const straight = Math.abs(((b[0] - a[0]) * x + (b[1] - a[1]) * y) / length)
      if (straight > 0.95) half = Math.min(half, other.road.width / 2)
      const closed = gap(line[0], line[line.length - 1]) < 3
      if (closed || (gap(at, line[0]) > 3 && gap(at, line[line.length - 1]) > 3)) on = { track: other, side: sideOf(inner, a, b) }
      else if (straight > 0.8) next = other
    }
  }
  return { at, half, on, next }
}

/** Two distances as one, with the corner between them rounded to a radius. */
function rounded(a: number, b: number, radius: number) {
  if (a >= radius || b >= radius) return Math.min(a, b)
  return Math.max(radius, Math.min(a, b)) - Math.hypot(radius - a, radius - b)
}

/** Whether a spot has no corner of two roads: round the back of one that the other stops on, or where one is the next. */
function unbroken(one: Near, two: Near) {
  return one.track.ends.some(({ on, next }, i) => {
    const far = i === 0 ? one.along : one.track.long - one.along
    return far < 40 && (next === two.track || (on?.track === two.track && on.side !== two.side))
  })
}

export class Junctions {
  readonly tracks: Track[]
  private readonly buckets = new Map<string, Piece[]>()

  constructor(roads: Road[]) {
    this.tracks = roads.map((road) => {
      const long = road.points.reduce((sum, p, i) => sum + (i === 0 ? 0 : gap(road.points[i - 1], p)), 0)
      const end = (at: MapPoint): End => ({ at, half: road.width / 2, on: null, next: null })
      return { road, long, ends: [end(road.points[0]), end(road.points[road.points.length - 1])] }
    })
    for (const track of this.tracks) track.ends = [endOf(track, false, this.tracks), endOf(track, true, this.tracks)]
    for (const track of this.tracks) {
      let from = 0
      track.road.points.slice(1).forEach((b, i) => {
        const a = track.road.points[i]
        const count = Math.ceil(gap(a, b) / PIECE)
        for (let k = 0; k < count; k++) {
          const at = (n: number): MapPoint => [a[0] + ((b[0] - a[0]) * n) / count, a[1] + ((b[1] - a[1]) * n) / count]
          const length = gap(a, b) / count
          this.store({ track, a: at(k), b: at(k + 1), from, length })
          from += length
        }
      })
    }
  }

  private store(piece: Piece) {
    const { a, b, track } = piece
    const room = track.road.width / 2 + CORNER + CELL
    const cell = (v: number) => Math.floor(v / BUCKET)
    for (let c = cell(Math.min(a[0], b[0]) - room); c <= cell(Math.max(a[0], b[0]) + room); c++) {
      for (let r = cell(Math.min(a[1], b[1]) - room); r <= cell(Math.max(a[1], b[1]) + room); r++) {
        const key = `${c},${r}`
        const bucket = this.buckets.get(key)
        if (bucket) bucket.push(piece)
        else this.buckets.set(key, [piece])
      }
    }
  }

  /** The roads whose edge is less than `CORNER` away. */
  near(p: MapPoint): Near[] {
    return this.among(this.buckets.get(`${Math.floor(p[0] / BUCKET)},${Math.floor(p[1] / BUCKET)}`) ?? [], p)
  }

  private among(pieces: Piece[], p: MapPoint): Near[] {
    const found: Near[] = []
    for (let i = 0; i < pieces.length; ) {
      const { track } = pieces[i]
      // The pieces of a road follow each other.
      let best = Infinity
      let piece = pieces[i]
      let share = 0
      for (; i < pieces.length && pieces[i].track === track; i++) {
        const { a, b, length } = pieces[i]
        const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (length * length)))
        const far = (p[0] - a[0] - (b[0] - a[0]) * t) ** 2 + (p[1] - a[1] - (b[1] - a[1]) * t) ** 2
        if (far < best) [best, piece, share] = [far, pieces[i], t]
      }
      const { a, b, from, length } = piece
      const far = Math.sqrt(best)
      const along = from + length * share
      // The round end of a road that stops on another stays well inside that.
      const end = along < 0.01 ? track.ends[0] : along > track.long - 0.01 ? track.ends[1] : null
      const off = far - (end?.on ? Math.min(end.half, end.on.track.road.width / 2) - 1 : halfAt(track, along))
      if (off > CORNER) continue
      const [x, y] = [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]
      found.push({ track, off, x: (p[0] - x) / (far || 1), y: (p[1] - y) / (far || 1), side: sideOf(p, a, b), along })
    }
    return found
  }

  /** How far outside the outline a spot is. Negative on the tar. `plain` leaves the corners as they are. */
  private outside(near: Near[]): { off: number; plain: number } {
    let plain = Infinity
    for (const { off } of near) plain = Math.min(plain, off)
    let off = plain
    for (let i = 0; i < near.length; i++) {
      for (let j = i + 1; j < near.length; j++) {
        const [one, two] = [near[i], near[j]]
        // Edges at a right angle get the full corner. Those of two roads side by side get none.
        const across = Math.abs(one.x * two.y - one.y * two.x)
        const facing = -(one.x * two.x + one.y * two.y)
        const radius = facing > 0 ? Math.max(CORNER * across, TIP * facing) : CORNER * across * across
        if (radius < 0.1 || unbroken(one, two) || unbroken(two, one)) continue
        off = Math.min(off, rounded(one.off, two.off, radius))
      }
    }
    return { off, plain }
  }

  /**
   * The outline as lines with the tar on one side, and the pieces of tar in the rounded corners, which no road covers by
   * itself.
   */
  trace(): { edges: MapPoint[][]; corners: MapPoint[][] } {
    /** Distances at the corners of the squares, by column and row. */
    const grid = new Map<number, { off: number; plain: number }>()
    const WIDE = 100000
    const key = (c: number, r: number) => (r + 5000) * WIDE + c + 5000
    const steps = BUCKET / CELL
    for (const [name, pieces] of this.buckets) {
      const [bc, br] = name.split(',').map(Number)
      for (let r = br * steps; r < (br + 1) * steps; r++) {
        for (let c = bc * steps; c < (bc + 1) * steps; c++) {
          const near = this.among(pieces, [c * CELL, r * CELL])
          if (near.length > 0) grid.set(key(c, r), this.outside(near))
        }
      }
    }

    /** Spots where the outline crosses a side of a square, by that side, and the one that follows each. */
    const spots = new Map<number, MapPoint>()
    const after = new Map<number, number>()
    const corners: MapPoint[][] = []
    const FAR = { off: CORNER, plain: CORNER }
    for (const at of grid.keys()) {
      const [c, r] = [(at % WIDE) - 5000, Math.floor(at / WIDE) - 5000]
      const square = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]].map(([x, y]) => ({ x, y, ...(grid.get(key(x, y)) ?? FAR) }))
      const wet = square.filter(({ off }) => off < 0).length
      if (wet === 0) continue
      const shape: MapPoint[] = []
      const leaves: number[] = []
      const enters: number[] = []
      square.forEach((one, i) => {
        const two = square[(i + 1) % 4]
        if (one.off < 0) shape.push([one.x * CELL, one.y * CELL])
        if (one.off < 0 === two.off < 0) return
        // The same name for a side from both of its squares.
        const side = key(Math.min(one.x, two.x), Math.min(one.y, two.y)) * 2 + (one.y === two.y ? 0 : 1)
        const t = one.off / (one.off - two.off)
        const spot: MapPoint = [(one.x + (two.x - one.x) * t) * CELL, (one.y + (two.y - one.y) * t) * CELL]
        spots.set(side, spot)
        shape.push(spot)
        ;(one.off < 0 ? leaves : enters).push(side)
      })
      // Where two bits of tar touch at a corner, `leaves` and `enters` take turns, and each leads to the next.
      leaves.forEach((side, i) => after.set(side, enters[square[0].off < 0 ? i : (i + 1) % enters.length]))
      if (square.some(({ off, plain }) => off < plain - 0.01 && off < CELL && plain > -CELL)) corners.push(shape)
    }

    const edges: MapPoint[][] = []
    const starts = new Set(after.values())
    // Lines that begin somewhere first, then those that go round.
    for (const start of [...[...after.keys()].filter((side) => !starts.has(side)), ...after.keys()]) {
      if (!after.has(start)) continue
      const line: MapPoint[] = []
      let side: number | undefined = start
      while (side !== undefined) {
        line.push(spots.get(side)!)
        const next: number | undefined = after.get(side)
        after.delete(side)
        side = next
      }
      if (line.length > 3) edges.push(simple(line))
    }
    return { edges, corners }
  }
}

/** Leaves out the points of a line that lie on the way between others. */
function simple(line: MapPoint[]): MapPoint[] {
  const keep = new Set([0, line.length - 1])
  const work: [number, number][] = [[0, line.length - 1]]
  // A line that ends where it began has no direction of its own.
  if (gap(line[0], line[line.length - 1]) < CELL) {
    const middle = Math.floor(line.length / 2)
    keep.add(middle)
    work.splice(0, 1, [0, middle], [middle, line.length - 1])
  }
  for (let span = work.pop(); span; span = work.pop()) {
    const [from, to] = span
    let [worst, off] = [-1, FLAT]
    for (let i = from + 1; i < to; i++) {
      const far = gap(line[i], nearestOn(line[i], line[from], line[to]))
      if (far > off) [worst, off] = [i, far]
    }
    if (worst < 0) continue
    keep.add(worst)
    work.push([from, worst], [worst, to])
  }
  return line.filter((_, i) => keep.has(i))
}
