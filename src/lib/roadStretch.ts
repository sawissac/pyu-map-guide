import type { RoadSpot } from '../data/parties'
import { ROADS } from '../data/roads'
import type { MapPoint, Road } from '../data/types'
import { nearestOn } from './smoothRoads'

/* Parts of a road: the one around a spot, for a party. All in reference pixels. */

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Any road or footpath of the maps, by its name. */
export const roadCalled = (id: string): Road | undefined => ROADS.find((road) => road.id === id)

/** How far along a line its nearest spot to `at` is, and that spot. */
export function alongLine(points: MapPoint[], at: MapPoint): { along: number; at: MapPoint; away: number } {
  let best = { along: 0, at: points[0], away: Infinity }
  let along = 0
  for (let i = 1; i < points.length; i++) {
    const near = nearestOn(at, points[i - 1], points[i])
    const away = gap(at, near)
    if (away < best.away) best = { along: along + gap(points[i - 1], near), at: near, away }
    along += gap(points[i - 1], points[i])
  }
  return best
}

export const lengthOf = (points: MapPoint[]) => points.reduce((sum, p, i) => (i ? sum + gap(points[i - 1], p) : 0), 0)

/** The part of a line between two distances from its start. */
export function cutLine(points: MapPoint[], from: number, to: number): MapPoint[] {
  const cut: MapPoint[] = []
  let along = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const long = gap(a, b)
    const spot = (d: number): MapPoint => [a[0] + ((b[0] - a[0]) * (d - along)) / long, a[1] + ((b[1] - a[1]) * (d - along)) / long]
    if (long > 0 && along + long > from && along < to) {
      if (cut.length === 0) cut.push(spot(Math.max(from, along)))
      cut.push(spot(Math.min(to, along + long)))
    }
    along += long
  }
  return cut
}

/** The stretch that a party takes. It stays as long near the end of the road, unless the road is shorter. Empty when there is no such road. */
export function stretchOf({ road, at, length }: RoadSpot): MapPoint[] {
  const points = roadCalled(road)?.points
  if (!points) return []
  const whole = lengthOf(points)
  if (length === null || length >= whole) return points
  const middle = Math.min(whole - length / 2, Math.max(length / 2, alongLine(points, at).along))
  return cutLine(points, middle - length / 2, middle + length / 2)
}
