import type * as THREE from 'three'
import { sampleGround } from './groundField'
import { BUILDINGS } from './plainBuildings'
import { pointInPolygon, toMap } from './space'

/*
 * What runs along the walls of a building, measured off its own model: how far each stretch of wall stands out with its
 * eaves, and how high those are. Scaffolding and party lights both follow it. In world units.
 */

export type Spot = [x: number, z: number]

/** Between two posts along a wall. */
export const BAY = 2
/** From the inner posts to the outer ones. */
export const DEPTH = 0.62
/** Between the building and the inner posts. */
const CLEAR = 0.28
/** What stands out further than this from a wall is a porch, and stays free. */
const PORCH = 1.7
/** How far from a wall something still belongs to it. */
const NEAR_WALL = 0.45
/** Steps of the measuring. */
const GRID = 0.5
/** Room that a side leaves to the one it meets in an inner corner. */
const INNER_CORNER = 1.9

/** Points on the edges of every triangle, close enough together that no gap wider than GRID is left. As x, y, z in turn. */
export function pointsOn(geometry: THREE.BufferGeometry): number[] {
  const position = geometry.getAttribute('position')
  const corner = (i: number) => geometry.index?.getX(i) ?? i
  const count = geometry.index?.count ?? position.count
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    const a = corner(i)
    const b = corner(i % 3 === 2 ? i - 2 : i + 1)
    const [ax, ay, az] = [position.getX(a), position.getY(a), position.getZ(a)]
    const [dx, dy, dz] = [position.getX(b) - ax, position.getY(b) - ay, position.getZ(b) - az]
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / GRID))
    for (let k = 0; k < steps; k++) {
      const y = ay + (dy * k) / steps
      // Steps and kerbs are no hindrance.
      if (y > 0.3) out.push(ax + (dx * k) / steps, y, az + (dz * k) / steps)
    }
  }
  return out
}

export type Side = {
  a: Spot
  length: number
  along: Spot
  /** Away from the building. */
  out: Spot
  /** Whether it meets the side before, and the one after, in an outer corner. */
  outer: [before: boolean, after: boolean]
}

export function sidesOf(outline: Spot[]): Side[] {
  const n = outline.length
  const area = outline.reduce((sum, [x, z], i) => sum + x * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * z, 0)
  const way = Math.sign(area)
  const ways = outline.map((a, i): Spot => {
    const b = outline[(i + 1) % n]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
  })
  const turnsOut = (i: number) => {
    const [before, after] = [ways[(i + n - 1) % n], ways[i % n]]
    return (before[0] * after[1] - before[1] * after[0]) * way > 0
  }
  return outline.map((a, i) => {
    const b = outline[(i + 1) % n]
    const [ux, uz] = ways[i]
    return { a, length: Math.hypot(b[0] - a[0], b[1] - a[1]), along: ways[i], out: [uz * way, -ux * way], outer: [turnsOut(i), turnsOut(i + 1)] }
  })
}

/** How far a stretch of wall stands out, with its eaves or a porch, and how high it is. */
function measure({ a, along, out }: Side, points: number[], from: number, to: number) {
  /** Whether anything is there, for each step away from the wall. */
  const taken: boolean[] = []
  const furthest: number[] = []
  let top = 0
  for (let i = 0; i < points.length; i += 3) {
    const [x, z] = [points[i] - a[0], points[i + 2] - a[1]]
    const t = x * along[0] + z * along[1]
    if (t < from || t > to) continue
    const d = x * out[0] + z * out[1]
    if (d < -NEAR_WALL || d > 6) continue
    const step = Math.max(0, Math.floor(d / GRID))
    taken[step] = true
    furthest[step] = Math.max(furthest[step] ?? 0, d)
    if (d < PORCH) top = Math.max(top, points[i + 1])
  }
  // Up to the first gap. Past that it is another wing, across a yard.
  let reach = 0
  for (let step = 0; taken[step]; step++) reach = furthest[step]
  return { reach, top }
}

/** A stretch of scaffolding along a side, from `from` to `to`. */
export type Run = { side: Side; from: number; to: number; off: number; top: number }

/** Whether scaffolding can stand there: not in another building, in the water or on a road. */
export function freeGround(x: number, z: number, own: string[]) {
  const at = toMap(x, z)
  const ground = sampleGround(...at)
  return ground.water > 0.2 && ground.road > -0.2 && !BUILDINGS.some((b) => !own.includes(b.id) && pointInPolygon(...at, b.roofPoints))
}

/**
 * The stretches of the walls that something can follow. `wanted` picks among the sides, and `free` says whether there is room
 * at a spot beside the wall.
 */
export function runsFor(outline: Spot[], points: number[], own: string[], wanted: (side: number) => boolean = () => true, free: typeof freeGround = freeGround): Run[] {
  const sides = sidesOf(outline)
  const measured = sides.map((side, i) => {
    const start = side.outer[0] ? 0 : INNER_CORNER
    const end = side.length - (side.outer[1] ? 0 : INNER_CORNER)
    if (!wanted(i) || end - start < 0.9) return null
    const count = Math.max(1, Math.round((end - start) / BAY))
    const size = (end - start) / count
    const bays = Array.from({ length: count }, (_, k) => {
      const from = start + k * size
      const { reach, top } = measure(side, points, from, from + size)
      const d = Math.min(reach, PORCH) + CLEAR + DEPTH / 2
      const t = from + size / 2
      const open = reach > PORCH || top < 0.4 || !free(side.a[0] + side.along[0] * t + side.out[0] * d, side.a[1] + side.along[1] * t + side.out[1] * d, own)
      return { from, reach, top, open }
    })
    const kept = bays.filter((bay) => !bay.open)
    if (kept.length === 0) return null
    return { side, bays, size, off: Math.max(...kept.map((bay) => bay.reach)) + CLEAR, top: Math.max(...kept.map((bay) => bay.top)) }
  })
  return measured.flatMap((here, i): Run[] => {
    if (!here) return []
    const { side, bays, size, off, top } = here
    const n = measured.length
    const runs: Run[] = []
    bays.forEach((bay, k) => {
      if (bay.open) return
      const last = runs.at(-1)
      if (last && Math.abs(last.to - bay.from) < 0.01) last.to += size
      else runs.push({ side, from: bay.from, to: bay.from + size, off, top })
      const run = runs.at(-1) as Run
      // Round an outer corner the two sides meet. One of them takes the corner itself.
      const before = measured[(i + n - 1) % n]
      const after = measured[(i + 1) % n]
      if (k === 0 && side.outer[0] && before && !before.bays.at(-1)?.open) run.from -= before.off + DEPTH
      if (k === bays.length - 1 && side.outer[1] && after && !after.bays[0].open) run.to += after.off
    })
    return runs
  })
}
