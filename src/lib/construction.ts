import * as THREE from 'three'
import type { Landmark } from '../data/campus'
import type { AddedPlot } from './addedPlots'
import { createBuildingModel } from './buildingGeometry'
import { sampleGround } from './groundField'
import { blocked } from './obstacles'
import { bar, block, merged, tinted, type Point3 } from './parts'
import { BUILDINGS } from './plainBuildings'
import { SCALE, mulberry32, pointInPolygon, toMap, toWorld } from './space'
import { subjectFor } from './subjects'

/*
 * What stands around a building while work goes on there. The scaffolding is measured off the building's own model: each
 * side as high as its eaves and just clear of them, with a gap wherever a porch stands out. In world units.
 */

type Spot = [x: number, z: number]

const STEEL = '#a9b3b6'
const TIMBER = '#c99a5b'
const NET = '#4f9a86'
const YELLOW = '#e9a92c'
const DARK = '#4a5257'
const CONCRETE = '#bdb8ac'
const RUST = '#9a5a3c'
const RED = '#d0472f'
const WHITE = '#f4efe4'

/** Between two posts along a wall. */
const BAY = 2
/** Between two decks. */
const LIFT = 1.15
/** From the inner posts to the outer ones. */
const DEPTH = 0.62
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
/** The smallest building that gets a crane, by its longest side. */
const CRANE_FROM = 6

/** Points on the edges of every triangle, close enough together that no gap wider than GRID is left. As x, y, z in turn. */
function pointsOn(geometry: THREE.BufferGeometry): number[] {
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

type Side = {
  a: Spot
  length: number
  along: Spot
  /** Away from the building. */
  out: Spot
  /** Whether it meets the side before, and the one after, in an outer corner. */
  outer: [before: boolean, after: boolean]
}

function sidesOf(outline: Spot[]): Side[] {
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
type Run = { side: Side; from: number; to: number; off: number; top: number }

/** Whether scaffolding can stand there: not in another building, in the water or on a road. */
function freeGround(x: number, z: number, own: string[]) {
  const at = toMap(x, z)
  const ground = sampleGround(...at)
  return ground.water > 0.2 && ground.road > -0.2 && !BUILDINGS.some((b) => !own.includes(b.id) && pointInPolygon(...at, b.roofPoints))
}

function runsFor(outline: Spot[], points: number[], own: string[], wanted: (side: number) => boolean = () => true): Run[] {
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
      const open = reach > PORCH || top < 0.4 || !freeGround(side.a[0] + side.along[0] * t + side.out[0] * d, side.a[1] + side.along[1] * t + side.out[1] * d, own)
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

/** Posts, decks, rails, braces and some netting. */
function scaffold({ side, from, to, off, top }: Run, random: () => number): THREE.BufferGeometry[] {
  const { a, along, out } = side
  const at = (t: number, d: number, y: number): Point3 => [a[0] + along[0] * t + out[0] * d, y, a[1] + along[1] * t + out[1] * d]
  const turn = Math.atan2(-along[1], along[0])
  const length = to - from
  const middle = (from + to) / 2
  const [inner, outer] = [off, off + DEPTH]
  const count = Math.max(1, Math.round(length / BAY))
  const size = length / count
  const deck = Math.max(0.75, top - 0.35)
  const lifts = Math.max(1, Math.round(deck / LIFT))
  const lift = deck / lifts
  const parts: THREE.BufferGeometry[] = []
  /** Something straight along the whole stretch. */
  const rail = (d: number, y: number, high: number, deep: number, color: string, long = length) => parts.push(block(at(middle, d, y), [long, high, deep], color, turn))

  for (let j = 0; j <= count; j++) {
    const t = from + j * size
    parts.push(bar(at(t, inner, 0), at(t, inner, deck + 0.1), 0.045, STEEL, 5), bar(at(t, outer, 0), at(t, outer, deck + 0.62), 0.045, STEEL, 5))
    parts.push(block(at(t, (inner + outer) / 2, 0), [0.2, 0.06, DEPTH + 0.26], TIMBER, turn))
    for (let k = 1; k <= lifts; k++) parts.push(block(at(t, (inner + outer) / 2, k * lift - 0.1), [0.05, 0.05, DEPTH], STEEL, turn))
  }
  for (let k = 1; k <= lifts; k++) {
    const y = k * lift
    rail(inner, y - 0.07, 0.05, 0.05, STEEL)
    rail(outer, y - 0.07, 0.05, 0.05, STEEL)
    rail((inner + outer) / 2, y, 0.05, DEPTH - 0.08, TIMBER, length + 0.16)
    rail(outer, y + 0.28, 0.035, 0.035, STEEL)
    rail(outer, y + 0.53, 0.035, 0.035, YELLOW)
  }
  for (let j = 0; j < count; j++) {
    const t = from + j * size
    // Zigzag up every other bay.
    if (j % 2 === 0) {
      for (let k = 0; k < lifts; k++) {
        const [start, end] = k % 2 === 0 ? [t, t + size] : [t + size, t]
        parts.push(bar(at(start, outer + 0.05, k * lift), at(end, outer + 0.05, (k + 1) * lift), 0.03, YELLOW, 4))
      }
    } else if (random() < 0.7) {
      const down = Math.floor(random() * lifts)
      parts.push(block(at(t + size / 2, outer + 0.07, down * lift + 0.08), [size - 0.1, (lifts - down) * lift + 0.4, 0.025], NET, turn))
    }
  }
  return parts
}

/** Striped boards on two feet, to keep people out. */
function barrier([x, z]: Spot, turn: number, length = 1.5): THREE.BufferGeometry[] {
  const [ux, uz] = [Math.cos(turn), -Math.sin(turn)]
  const stripes = 5
  const wide = length / stripes
  return [
    ...[-1, 1].map((end) => block([x + ux * end * length * 0.38, 0, z + uz * end * length * 0.38], [0.07, 0.62, 0.34], DARK, turn)),
    ...Array.from({ length: stripes }, (_, i) => {
      const t = (i - (stripes - 1) / 2) * wide
      return [0.24, 0.5].map((y) => block([x + ux * t, y, z + uz * t], [wide, 0.17, 0.09], i % 2 === 0 ? RED : WHITE, turn))
    }).flat(),
  ]
}

/** What can be turned about the head of a crane, with its jib along +x. `load` is how far down the hook hangs. */
function createJib(length: number, load: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const [low, high, half] = [0.15, 0.7, 0.26]
  const back = -Math.max(2.2, length * 0.34)
  const steps = Math.round(length / 0.8)
  for (const side of [-half, half]) parts.push(bar([back, low, side], [length, low, side], 0.05, YELLOW, 4))
  parts.push(bar([0.3, high, 0], [length - 0.4, high, 0], 0.05, YELLOW, 4))
  for (let i = 0; i < steps; i++) {
    const [x, next] = [0.3 + ((length - 0.4) * i) / steps, 0.3 + ((length - 0.4) * (i + 1)) / steps]
    for (const side of [-half, half]) parts.push(bar([x, low, side], [(x + next) / 2, high, 0], 0.028, YELLOW, 4), bar([(x + next) / 2, high, 0], [next, low, side], 0.028, YELLOW, 4))
  }
  // The peak, and what holds the jib from it.
  parts.push(bar([-0.25, 0, 0], [0, 2, 0], 0.07, YELLOW, 4), bar([0.25, 0, 0], [0, 2, 0], 0.07, YELLOW, 4))
  parts.push(bar([0, 2, 0], [length * 0.68, high, 0], 0.025, DARK, 4), bar([0, 2, 0], [back + 0.4, low, 0], 0.025, DARK, 4))
  parts.push(block([back + 0.45, low - 0.55, 0], [0.75, 0.75, 0.62], CONCRETE), block([0.1, -0.35, 0.55], [0.6, 0.66, 0.5], WHITE), block([0.42, -0.12, 0.55], [0.03, 0.34, 0.42], DARK))
  parts.push(tinted(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 10).translate(0, -0.02, 0), DARK))
  const hook = length * 0.72
  parts.push(block([hook, low - 0.12, 0], [0.5, 0.12, 0.6], DARK), bar([hook, low - 0.1, 0], [hook, low - load, 0], 0.022, DARK, 4))
  // A bundle of planks.
  for (const end of [-0.6, 0.6]) parts.push(bar([hook, low - load, 0], [hook + end, low - load - 0.5, 0], 0.018, DARK, 4))
  parts.push(block([hook, low - load - 0.75, 0], [1.6, 0.25, 0.45], TIMBER))
  return merged(parts)
}

function createMast([x, z]: Spot, height: number): THREE.BufferGeometry[] {
  const half = 0.32
  const corners = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([sx, sz]): Spot => [x + sx * half, z + sz * half])
  const levels = Math.max(2, Math.round(height / 0.85))
  const parts = [block([x, 0, z], [2, 0.32, 2], CONCRETE)]
  corners.forEach(([cx, cz], i) => {
    const [nx, nz] = corners[(i + 1) % 4]
    parts.push(bar([cx, 0.3, cz], [cx, height, cz], 0.055, YELLOW, 4))
    for (let k = 0; k < levels; k++) {
      const [low, high] = [0.3 + ((height - 0.3) * k) / levels, 0.3 + ((height - 0.3) * (k + 1)) / levels]
      const [from, to] = (k + i) % 2 === 0 ? [corners[i], [nx, nz]] : [[nx, nz], corners[i]]
      parts.push(bar([from[0], low, from[1]], [to[0], high, to[1]], 0.028, YELLOW, 4), bar([cx, high, cz], [nx, high, nz], 0.028, YELLOW, 4))
    }
  })
  for (const [dx, dz, turn] of [[0, 1.45, 0], [0, -1.45, 0], [1.45, 0, Math.PI / 2], [-1.45, 0, Math.PI / 2]]) parts.push(...barrier([x + dx, z + dz], turn))
  return parts
}

const ROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 1.5, Math.sin((i / 8) * Math.PI * 2) * 1.5])

/** Where the crane stands: beside the building, on clear ground, and rather behind it as its close-up shows it. */
function craneSpot(outlines: Spot[][], runs: Run[], centre: THREE.Vector3, azimuth: number): Spot | null {
  const a = THREE.MathUtils.degToRad(azimuth)
  let best: { at: Spot; score: number } | null = null
  for (const side of outlines.flatMap(sidesOf)) {
    const off = Math.max(1, ...runs.filter((run) => run.side.a === side.a).map((run) => run.off)) + DEPTH + 1.9
    for (const share of [-0.05, 0.2, 0.5, 0.8, 1.05]) {
      const t = share * side.length
      const at: Spot = [side.a[0] + side.along[0] * t + side.out[0] * off, side.a[1] + side.along[1] * t + side.out[1] * off]
      const near = [[0, 0], ...ROUND].map(([dx, dz]): Spot => [at[0] + dx, at[1] + dz])
      if (!near.every(([x, z]) => freeGround(x, z, []) && !outlines.some((o) => pointInPolygon(x, z, o)))) continue
      const [dx, dz] = [at[0] - centre.x, at[1] - centre.z]
      const behind = -(dx * Math.sin(a) + dz * Math.cos(a)) / Math.hypot(dx, dz)
      // Trees, lamps and the like can be stood among, but better not.
      const score = behind - near.filter(([x, z]) => blocked(x, z)).length * 0.4
      if (!best || score > best.score) best = { at, score }
    }
  }
  return best?.at ?? null
}

const NEW_LIFT = 1.2
const NEW_FLOORS = 2

/** A bare concrete frame with its rods sticking out, where a small building that was added goes up. */
function createFrame({ centre, half, out }: AddedPlot): THREE.BufferGeometry {
  const [wide, deep] = half.map((h) => h * SCALE)
  const parts = [block([0, 0, 0], [wide * 2 + 0.3, 0.16, deep * 2 + 0.3], CONCRETE)]
  const [across, along] = [wide, deep].map((h) => (h > 1.6 ? [-1, 0, 1] : [-1, 1]).map((i) => i * (h - 0.25)))
  const top = NEW_FLOORS * NEW_LIFT
  for (let floor = 1; floor <= NEW_FLOORS; floor++) parts.push(block([0, floor * NEW_LIFT - 0.16, 0], [wide * 2, 0.18, deep * 2], CONCRETE))
  for (const dx of across) {
    for (const dz of along) {
      parts.push(block([dx, 0, dz], [0.3, top, 0.3], CONCRETE))
      // One corner is already a floor further.
      const up = dx <= 0 && dz <= 0 ? 0.8 : 0.12
      parts.push(block([dx, top, dz], [0.3, up, 0.3], CONCRETE))
      for (const [rx, rz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) parts.push(bar([dx + rx * 0.09, top + up, dz + rz * 0.09], [dx + rx * 0.09, top + up + 0.42, dz + rz * 0.09], 0.018, RUST, 4))
    }
  }
  parts.push(block([wide * 0.42, top + 0.02, deep * 0.46], [1.1, 0.3, 0.6], TIMBER, 0.4), block([wide * 0.46, top + 0.02, -deep * 0.42], [0.7, 0.42, 0.5], RUST, -0.2))
  const [x, z] = toWorld(centre)
  // Its front looks along +z until it is turned to the road.
  return merged(parts).rotateY(Math.atan2(out[0], out[1])).translate(x, 0, z)
}

export type ConstructionSite = {
  /** All that stands still. */
  works: THREE.BufferGeometry
  crane: { at: Point3; jib: THREE.BufferGeometry; heading: number } | null
}

/** What stands around a landmark while it is under construction, or null when there is no room for any of it. */
export function createSite({ id, footprints, at, plot }: Landmark): ConstructionSite | null {
  const subject = subjectFor(id)
  // One that was added has nothing to work on where it found no room.
  if (!subject || (at && !plot)) return null
  const random = mulberry32([...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) | 0, 7))

  // A field has no walls to work on, so it is only closed off.
  if (footprints.length === 0 && !plot) {
    const outline = subject.corners.map((c): Spot => [c.x, c.z])
    const fence = sidesOf(outline).flatMap(({ a, along, length }) => {
      const count = Math.floor(length / 2.1)
      return Array.from({ length: count }, (_, i): Spot => [a[0] + (along[0] * length * (i + 0.5)) / count, a[1] + (along[1] * length * (i + 0.5)) / count])
        .filter(([x, z]) => freeGround(x, z, []))
        .flatMap((spot) => barrier(spot, Math.atan2(-along[1], along[0]), 1.7))
    })
    return fence.length > 0 ? { works: merged(fence), crane: null } : null
  }

  const parts: THREE.BufferGeometry[] = []
  const outlines: Spot[][] = []
  const runs: Run[] = []
  let top = 0
  if (plot) {
    const outline = plot.walls.map((p): Spot => toWorld(p))
    const frame = createFrame(plot)
    outlines.push(outline)
    // At the back and on one side only, so that the frame is seen.
    runs.push(...runsFor(outline, pointsOn(frame), [], (side) => side === 0 || side === 3))
    parts.push(frame)
    top = NEW_FLOORS * NEW_LIFT + 1.2
  } else {
    for (const building of BUILDINGS.filter((b) => footprints.includes(b.id))) {
      const model = createBuildingModel(building.id)
      if (!model) continue
      const points = pointsOn(model)
      model.dispose()
      const outline = building.points.map((p): Spot => toWorld(p))
      outlines.push(outline)
      runs.push(...runsFor(outline, points, footprints))
      for (let i = 1; i < points.length; i += 3) top = Math.max(top, points[i])
    }
  }
  for (const run of runs) parts.push(...scaffold(run, random))

  let crane: ConstructionSite['crane'] = null
  const spot = plot || subject.reach >= CRANE_FROM ? craneSpot(outlines, runs, subject.centre, subject.azimuth ?? 0) : null
  if (spot) {
    const height = top + 3.4
    const [dx, dz] = [subject.centre.x - spot[0], subject.centre.z - spot[1]]
    parts.push(...createMast(spot, height))
    crane = { at: [spot[0], height, spot[1]], jib: createJib(THREE.MathUtils.clamp(Math.hypot(dx, dz) + 2, 6, 13), 1.6), heading: Math.atan2(-dz, dx) }
  }
  return parts.length > 0 ? { works: merged(parts), crane } : null
}
