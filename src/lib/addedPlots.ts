import { CAR_PARKS, COURTS, PONDS, TRACK, type LandmarkUse } from '../data/campus'
import { LANES_3D } from '../data/lanes'
import { ROADS, WATERWAYS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { BUILDINGS } from './plainBuildings'
import { EAVES } from './roofGeometry'
import { SCALE, mapOutline, pointInPolygon, smoothLoop } from './space'

/*
 * Where the small buildings stand that the map gives to the ones added in the dashboard, which have a spot but no shape.
 * Each turns its front, with the door, to the nearest road. Where the spot itself is too tight, it moves aside a
 * little, or gets a smaller one. All in reference pixels.
 */

export type AddedPlot = {
  centre: MapPoint
  /** Half its size: along the front, and from front to back. */
  half: [along: number, out: number]
  /** Straight out of the front, towards the road. */
  out: MapPoint
  /** Corners of the walls: the two at the back, then the two at the front. */
  walls: MapPoint[]
  /** Outline of the roof, eaves included. */
  roof: MapPoint[]
  /** Middle of the doorstep. */
  door: MapPoint
  /** Height up to the eaves. */
  height: number
}

type Added = {
  id: string
  at: MapPoint
  use: LandmarkUse
  floors?: number | null
  /** When it was added, as the database writes it. */
  since?: string
}
type Size = [front: number, depth: number]

/** Wide enough for a window on either side of the door. */
const HOUSE: Size = [54, 40]
/** Only the door fits in its front. */
const HUT: Size = [30, 26]
/** Uses that never need more than a hut. */
const HUTS: LandmarkUse[] = ['gate', 'stop', 'atm']
/** Height of a floor, and of what comes on top. */
const FLOOR = 12
const TOP = 7
/** These are small buildings, however many floors are filled in. */
const MOST_FLOORS = 4
/** A hut would look like a tower. */
const MOST_IN_HUT = 2

/** How far it may move aside. Within the first of these a hut on the spot is not better yet. */
const NUDGE = 16
const FURTHEST = 72
const STEP = 6
const WAYS = 16
/** Free ground around the eaves. */
const ROOM = 3
/** Between the points of its ground that are looked at. */
const GRID = 5
/** Free ground before the door. */
const PORCH = 18

type Line = { a: MapPoint; b: MapPoint; /** Half its width. */ room: number }
const linesOf = (all: { points: MapPoint[]; width: number }[]) =>
  all.flatMap(({ points, width }) => points.slice(1).map((b, i): Line => ({ a: points[i], b, room: width / 2 })))
/** What the door can face. Footpaths too, since many spots are far from any other road. */
const WALKABLE = linesOf([...ROADS, ...LANES_3D])
const STREAMS = linesOf(WATERWAYS)
const reach = TRACK.halfStraight + TRACK.halfWidth
const box = ([x, y]: MapPoint, [w, h]: MapPoint): MapPoint[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const TAKEN: MapPoint[][] = [
  ...BUILDINGS.map((b) => b.roofPoints),
  ...PONDS.map((pond) => smoothLoop(pond.points)),
  ...CAR_PARKS.map((lot) => lot.points),
  ...COURTS.map((court) => box(court.corner, court.size)),
  box([TRACK.centre[0] - TRACK.halfWidth, TRACK.centre[1] - reach], [TRACK.halfWidth * 2, reach * 2]),
]
const EDGE = mapOutline()

function nearestOn([x, y]: MapPoint, [ax, ay]: MapPoint, [bx, by]: MapPoint): MapPoint {
  const [dx, dy] = [bx - ax, by - ay]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return [ax + dx * t, ay + dy * t]
}
const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** What is near enough to a spot to matter to a plot that moves aside from it. */
type Surroundings = { roads: Line[]; streams: Line[]; taken: MapPoint[][] }

function surroundingsOf(at: MapPoint): Surroundings {
  const away = ({ a, b, room }: Line) => gap(nearestOn(at, a, b), at) - room
  // The nearest road of anywhere it can move to is no further than this. Neither is anything it could touch.
  const most = Math.min(...WALKABLE.map(away)) + FURTHEST * 2 + 60
  const near = (line: Line) => away(line) < most
  const [w, n, e, s] = [at[0] - most, at[1] - most, at[0] + most, at[1] + most]
  const taken = TAKEN.filter((area) => area.some(([x]) => x > w) && area.some(([x]) => x < e) && area.some(([, y]) => y > n) && area.some(([, y]) => y < s))
  return { roads: WALKABLE.filter(near), streams: STREAMS.filter(near), taken }
}

/** The way from a point to the road nearest to it, by the edge of that road. */
function toRoad(from: MapPoint, roads: Line[]): MapPoint {
  let best = Infinity
  let way: MapPoint = [0, 1]
  for (const { a, b, room } of roads) {
    const spot = nearestOn(from, a, b)
    const away = gap(from, spot)
    // The road runs on past the edge of the map in the data.
    if (away - room >= best || away < 0.1 || !pointInPolygon(...spot, EDGE)) continue
    best = away - room
    way = [(spot[0] - from[0]) / away, (spot[1] - from[1]) / away]
  }
  return way
}

function plotAt(centre: MapPoint, [front, depth]: Size, floors: number, out: MapPoint): AddedPlot {
  const along: MapPoint = [-out[1], out[0]]
  const at = (a: number, o: number): MapPoint => [centre[0] + along[0] * a + out[0] * o, centre[1] + along[1] * a + out[1] * o]
  const corners = (a: number, o: number) => [at(-a, -o), at(a, -o), at(a, o), at(-a, o)]
  const half: Size = [front / 2, depth / 2]
  const eaves = EAVES / SCALE
  return { centre, half, out, walls: corners(...half), roof: corners(half[0] + eaves, half[1] + eaves), door: at(0, half[1]), height: floors * FLOOR + TOP }
}

/** Whether a point is on a plot, within some room around its walls, or if `porch` right before its door. */
export function onAddedPlot({ centre, half, out }: AddedPlot, [x, y]: MapPoint, room: number, porch = true): boolean {
  const [dx, dy] = [x - centre[0], y - centre[1]]
  const along = Math.abs(dy * out[0] - dx * out[1])
  const ahead = dx * out[0] + dy * out[1]
  return (along < half[0] + room && Math.abs(ahead) < half[1] + room) || (porch && ahead > 0 && ahead < half[1] + PORCH && along < 8 + room)
}

/** Whether nothing of the campus is under a plot, nor another plot. */
function isFree(plot: AddedPlot, others: AddedPlot[], { roads, streams, taken }: Surroundings): boolean {
  const { centre, half, out } = plot
  const [a, o] = half.map((h) => h + EAVES / SCALE + ROOM)
  const radius = Math.hypot(a, o)
  const lines = [...roads, ...streams].filter(({ a: from, b: to, room }) => gap(nearestOn(centre, from, to), centre) < radius + room)
  const [columns, rows] = [Math.ceil((a * 2) / GRID), Math.ceil((o * 2) / GRID)]
  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j <= rows; j++) {
      const [s, t] = [-a + (a * 2 * i) / columns, -o + (o * 2 * j) / rows]
      const p: MapPoint = [centre[0] - out[1] * s + out[0] * t, centre[1] + out[0] * s + out[1] * t]
      if (!pointInPolygon(...p, EDGE)) return false
      if (lines.some((line) => gap(nearestOn(p, line.a, line.b), p) < line.room)) return false
      if (taken.some((area) => pointInPolygon(...p, area)) || others.some((other) => onAddedPlot(other, p, EAVES / SCALE))) return false
    }
  }
  return true
}

function plotFor({ at, use, floors }: Added, others: AddedPlot[]): AddedPlot | null {
  // Something inside another building, such as a shop, has that one to stand for it.
  if (BUILDINGS.some((b) => pointInPolygon(...at, b.points))) return null
  const high = Math.min(MOST_FLOORS, Math.max(1, floors ?? 1))
  const near = surroundingsOf(at)
  const search = (size: Size, from: number, to: number) => {
    for (let away = from; away <= to; away += STEP) {
      for (let i = 0; i < (away === 0 ? 1 : WAYS); i++) {
        const angle = (i / WAYS) * Math.PI * 2
        const centre: MapPoint = [at[0] + Math.cos(angle) * away, at[1] + Math.sin(angle) * away]
        // Seen at once, before the nearest road is looked for.
        if (!pointInPolygon(...centre, EDGE) || near.taken.some((area) => pointInPolygon(...centre, area))) continue
        const plot = plotAt(centre, size, size === HUT ? Math.min(high, MOST_IN_HUT) : high, toRoad(centre, near.roads))
        if (isFree(plot, others, near)) return plot
      }
    }
    return null
  }
  const hut = HUTS.includes(use)
  return (hut ? null : search(HOUSE, 0, NUDGE)) ?? search(HUT, 0, NUDGE) ?? (hut ? null : search(HOUSE, NUDGE, FURTHEST)) ?? search(HUT, NUDGE, FURTHEST)
}

/** What has been worked out before. Only a few of them ever change at a time. */
let last: { key: string; plots: Map<string, AddedPlot> } | null = null

/** A plot for each that was added, by id. One that has no room anywhere near its spot is left out. */
export function plotsFor(added: Added[]): Map<string, AddedPlot> {
  // A newer one makes way for those before it, so that adding one never moves another.
  const all = added
    .map(({ id, at, use, floors, since = '' }) => ({ id, at, use, floors, since }))
    .sort((a, b) => (a.since === b.since ? (a.id < b.id ? -1 : 1) : a.since < b.since ? -1 : 1))
  const key = JSON.stringify(all)
  if (last?.key === key) return last.plots
  const plots = new Map<string, AddedPlot>()
  for (const one of all) {
    const plot = plotFor(one, [...plots.values()])
    if (plot) plots.set(one.id, plot)
  }
  last = { key, plots }
  return plots
}
