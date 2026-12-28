import * as THREE from 'three'
import { FLAGPOLE } from '../data/campus'
import type { MapPoint } from '../data/types'
import { ROADS } from '../data/roads'
import { joinParts, type Parts } from './culling'
import { blocksDoor } from './entrances'
import { sampleGround } from './groundField'
import { block, merged } from './parts'
import { SCALE, mapOutline, pointInPolygon, toWorld } from './space'

/*
 * Low fences beside the avenue through the campus. They are not on the maps. A fence is open in front of doors, at
 * the flagpole, and wherever another road or a footpath meets its road, and stops short of water, courts and buildings.
 * Every piece belongs to the road nearest to it, so no two fences cross.
 */

/** The roads with a fence. More of them soon look cluttered. */
const FENCED = new Set(['avenue-west', 'avenue-east'])
/** From the edge of a road to its fence, in reference pixels. */
const FENCE_AWAY = 7.5
/** Room the flagpole gets, in reference pixels. */
const FLAG_ROOM = 12
/** Shortest fence worth building, in reference pixels. */
const SHORTEST = 34
/** In world units. */
const FENCE_HEIGHT = 0.42
const POST_EVERY = 1.6
const PICKET_EVERY = 0.24

const WHITE = '#ece0cc'
const RAIL = '#dccfb9'

/** One straight piece of fence. */
type Run = { from: MapPoint; to: MapPoint }

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** A line moved sideways, to its left for positive distances. */
function beside(points: MapPoint[], away: number): MapPoint[] {
  const sides = points.slice(1).map((b, i): MapPoint => {
    const a = points[i]
    const length = gap(a, b) || 1
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
  })
  return points.map((p, i) => {
    const [one, two] = [sides[Math.max(0, i - 1)], sides[Math.min(sides.length - 1, i)]]
    // Sharp bends would send the line far out.
    const stretch = away / Math.max(0.6, 1 + one[0] * two[0] + one[1] * two[1])
    return [p[0] + (one[0] + two[0]) * stretch, p[1] + (one[1] + two[1]) * stretch]
  })
}

let fences: Run[][] | null = null

/** The fences, each as the straight pieces it is made of. Worked out once. */
export function roadFences(): Run[][] {
  fences ??= layOut()
  return fences
}

function layOut(): Run[][] {
  const edge = mapOutline()
  const fits = (p: MapPoint) => {
    const { road, water, building, paved } = sampleGround(...p)
    // Any closer to a road than it should be means another one.
    return road > FENCE_AWAY * SCALE - 0.12 && !blocksDoor(p, 2) && gap(p, FLAGPOLE) > FLAG_ROOM && water > 0.4 && building > 0.6 && paved > 0.4 && pointInPolygon(...p, edge)
  }
  return ROADS.filter(({ id }) => FENCED.has(id)).flatMap(({ points, width }) =>
    [1, -1].flatMap((side) => {
      const line = beside(points, side * (width / 2 + FENCE_AWAY))
      const found: Run[][] = []
      let fence: Run[] = []
      const finish = () => {
        if (fence.reduce((sum, { from, to }) => sum + gap(from, to), 0) >= SHORTEST) found.push(fence)
        fence = []
      }
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]]
        const steps = Math.max(1, Math.ceil(gap(a, b) / 2))
        const at = (k: number): MapPoint => [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]
        let start = -1
        for (let k = 0; k <= steps; k++) {
          const free = fits(at(k))
          if (free && start < 0) start = k
          if (free && k < steps) continue
          const end = free ? k : k - 1
          if (start >= 0 && end > start) fence.push({ from: at(start), to: at(end) })
          start = -1
          if (!free) finish()
        }
      }
      finish()
      return found
    }),
  )
}

/** Posts and rails, with pickets between them up close. */
function createFence({ from, to }: Run, pickets: boolean): THREE.BufferGeometry[] {
  const [[ax, az], [bx, bz]] = [toWorld(from), toWorld(to)]
  const length = Math.hypot(bx - ax, bz - az)
  const turn = Math.atan2(-(bz - az), bx - ax)
  const [cx, cz] = [(ax + bx) / 2, (az + bz) / 2]
  const posts = Math.max(1, Math.round(length / POST_EVERY))
  const spread = (count: number, make: (x: number, z: number) => THREE.BufferGeometry) =>
    Array.from({ length: count + 1 }, (_, i) => make(ax + ((bx - ax) * i) / count, az + ((bz - az) * i) / count))
  return [
    ...[0.13, 0.29].map((y) => block([cx, y, cz], [length, 0.05, 0.035], RAIL, turn)),
    ...spread(posts, (x, z) => block([x, 0, z], [0.085, FENCE_HEIGHT + 0.05, 0.085], WHITE, turn)),
    ...(pickets ? spread(Math.max(1, Math.round(length / PICKET_EVERY)), (x, z) => block([x, 0.04, z], [0.085, FENCE_HEIGHT - 0.05, 0.05], WHITE, turn)) : []),
  ]
}

/** All fences in one mesh, of which each piece can be left out. */
export function createFenceParts(detail: 'near' | 'far'): Parts {
  // A piece at a time, since a whole fence can be longer than the picture is wide.
  return joinParts(roadFences().flatMap((fence) => fence.map((run) => merged(createFence(run, detail === 'near')))))
}
