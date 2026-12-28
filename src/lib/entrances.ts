import { CHAPEL, PLOTS } from '../data/campus'
import { ROADS } from '../data/roads'
import type { MapPoint, Plot } from '../data/types'
import { alongPlot, onPlot } from './outlines'
import { BUILDINGS, type PlainBuilding } from './plainBuildings'
import { SCALE, clipToMap, pointInPolygon } from './space'

/*
 * Where the doors go. They are not on the maps, so they are worked out: a door goes in the wall that faces the nearest
 * road. Small buildings get one, big or long ones get two.
 */

/** A building with a wall this long gets two doors, in reference pixels. */
const LONG_WALL = 70
/** Shortest wall with room for both doors, in reference pixels. */
const ROOM_FOR_TWO = 44
/** A building with this much ground gets two doors as well, in square pixels. */
const BIG = 4500
/** How far away a road may be for a wall to face it, in reference pixels. */
const FURTHEST = 300
/** Width of the space one window takes in a wall, in world units. */
export const WINDOW_PITCH = 1.55
/** How far the corners of a building are rounded, in world units. */
export const CORNER = 0.32

export type Door = {
  building: string
  /** Middle of the doorstep, on the wall. */
  at: MapPoint
  /** Along the wall, and straight out of it. */
  along: MapPoint
  out: MapPoint
}

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Points along the middle of every road. Footpaths are not among them. */
const ON_ROADS = ROADS.filter(({ kind }) => kind !== 'path').flatMap(({ points }) =>
  points.slice(1).flatMap((b, i): MapPoint[] => {
    const a = points[i]
    const steps = Math.ceil(gap(a, b) / 6)
    return Array.from({ length: steps + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps])
  }),
)

const FOOTPRINTS = BUILDINGS.map(({ points }) => {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])]
  return { points, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...ys), south: Math.max(...ys) }
})
const isBuilt = ([x, y]: MapPoint) =>
  FOOTPRINTS.some(({ points, west, east, north, south }) => x > west && x < east && y > north && y < south && pointInPolygon(x, y, points))

/** Whether no building stands between a door and a road. */
function sees(at: MapPoint, road: MapPoint) {
  const length = gap(at, road)
  for (let d = 3; d < length; d += 4) {
    if (isBuilt([at[0] + ((road[0] - at[0]) * d) / length, at[1] + ((road[1] - at[1]) * d) / length])) return false
  }
  return true
}

/** How far the nearest road in front of a door is. Roads to its side seem further. */
function toRoad(at: MapPoint, out: MapPoint) {
  const roads = ON_ROADS.flatMap((road) => {
    const length = gap(at, road)
    if (length > FURTHEST || length < 1) return []
    const facing = ((road[0] - at[0]) * out[0] + (road[1] - at[1]) * out[1]) / length
    return facing < 0.7 ? [] : [{ road, far: length * (2 - facing) }]
  }).sort((a, b) => a.far - b.far)
  // If the nearest dozens are hidden, so is the rest.
  return roads.slice(0, 60).find(({ road }) => sees(at, road))?.far ?? FURTHEST * 3
}

type Wall = { a: MapPoint; along: MapPoint; out: MapPoint; length: number; /** Straight part, without the round corners. */ from: number; to: number }

function wallsOf(points: MapPoint[]): Wall[] {
  const lengths = points.map((a, i) => gap(a, points[(i + 1) % points.length]))
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    const length = lengths[i]
    const along: MapPoint = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    let out: MapPoint = [along[1], -along[0]]
    const middle: MapPoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    if (pointInPolygon(middle[0] + out[0], middle[1] + out[1], points)) out = [-out[0], -out[1]]
    const round = (other: number) => Math.min(CORNER / SCALE, length * 0.35, other * 0.35)
    const from = round(lengths[(i + points.length - 1) % points.length])
    return { a, along, out, length, from, to: length - round(lengths[(i + 1) % points.length]) }
  })
}

/** A spot on a wall, moved to the nearest window, whose place the door takes. */
function spotOn({ a, along, from, to }: Wall, share: number): MapPoint {
  const windows = Math.floor(((to - from) * SCALE) / WINDOW_PITCH)
  const t = windows > 0 ? (Math.min(windows - 1, Math.floor(share * windows)) + 0.5) / windows : 0.5
  const d = from + (to - from) * t
  return [a[0] + along[0] * d, a[1] + along[1] * d]
}

/** Known from photographs: at the tip of an arm of the chapel. */
function chapelDoor(): Door {
  const angle = (CHAPEL.turn * Math.PI) / 180
  const out: MapPoint = [Math.cos(angle), Math.sin(angle)]
  const at: MapPoint = [CHAPEL.centre[0] + out[0] * CHAPEL.reach, CHAPEL.centre[1] + out[1] * CHAPEL.reach]
  return { building: CHAPEL.footprint, at, along: [-out[1], out[0]], out }
}

/** Known from photographs, or set by hand. */
function plotDoors(plot: Plot): Door[] {
  return plot.doors.map(({ at, out }) => ({
    building: plot.footprint,
    at: onPlot(plot, at),
    along: alongPlot(plot, [-out[1], out[0]]),
    out: alongPlot(plot, out),
  }))
}

function doorsOf(building: PlainBuilding): Door[] {
  if (building.id === CHAPEL.footprint) return [chapelDoor()]
  const plot = PLOTS.find(({ footprint }) => footprint === building.id)
  if (plot) return plotDoors(plot)
  const points = clipToMap(building.points)
  if (points.length < 3) return []
  const walls = wallsOf(points)
  const longest = Math.max(...walls.map(({ length }) => length))
  const area = Math.abs(points.reduce((sum, p, i) => sum + p[0] * points[(i + 1) % points.length][1] - p[1] * points[(i + 1) % points.length][0], 0)) / 2
  const doorIn = (wall: Wall, share: number): Door => ({ building: building.id, at: spotOn(wall, share), along: wall.along, out: wall.out })

  const nearestFirst = walls
    // Short walls are mostly nooks.
    .filter(({ length }) => length >= Math.min(24, longest * 0.45))
    .map((wall) => {
      const { at, out } = doorIn(wall, 0.5)
      // A door right against another building is no use.
      const blocked = isBuilt([at[0] + out[0] * 8, at[1] + out[1] * 8]) ? 5000 : 0
      return { wall, far: toRoad(at, out) + blocked }
    })
    .sort((a, b) => a.far - b.far)
    .map(({ wall }) => wall)
  const [first, second = first] = nearestFirst
  if (longest < LONG_WALL && area < BIG) return [doorIn(first, 0.5)]
  // Both in the same wall where there is room, so that both face the road.
  return first.length >= ROOM_FOR_TWO ? [doorIn(first, 0.22), doorIn(first, 0.78)] : [doorIn(first, 0.5), doorIn(second, 0.5)]
}

export const DOORS: Door[] = BUILDINGS.flatMap(doorsOf)

/** Whether something at a point, reaching `room` around it, would stand in the way of a door. In reference pixels. */
export function blocksDoor([x, y]: MapPoint, room: number) {
  return DOORS.some(({ at, along, out }) => {
    const [dx, dy] = [x - at[0], y - at[1]]
    const ahead = dx * out[0] + dy * out[1]
    return ahead > -2 && ahead < 26 + room && Math.abs(dx * along[0] + dy * along[1]) < 6 + room
  })
}
