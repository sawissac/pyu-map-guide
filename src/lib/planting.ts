import { ARENA, ARENA_OUTLINE, CAMPUS_BUILDINGS, CHAPEL, COURTS, FLAGPOLE, GRADUATE, LAW, LIBRARY, PLOTS, PONDS, PRESIDENT, STUDENTS } from '../data/campus'
import { ROADS } from '../data/roads'
import { V_COMMUNITY_TREES } from '../data/vCommunityTrees'
import type { MapPoint, Plot } from '../data/types'
import { HEDGE_LENGTH, type BushKind } from './bushModels'
import { DOORS, blocksDoor } from './entrances'
import { sampleGround } from './groundField'
import { alongPlot, keptClear, onPlot } from './outlines'
import { BUILDINGS } from './plainBuildings'
import type { PropKind } from './propModels'
import { MAP_H, MAP_W, MAP_X, MAP_Y, SCALE, mapOutline, mulberry32, pointInPolygon, smoothLoop, toWorld } from './space'
import type { TreeKind } from './treeModels'
import { roadFences } from './fences'

/*
 * What grows and stands on the campus, and where. Each kind has its own places.
 *
 * Trees:
 *   orange     focal points: the roundabouts, and in front of the chapel
 *   narrow     either side of the doors of campus buildings
 *   spreading  along footpaths and around ponds
 *   round      in rows along the main roads of the campus, on lawns and on open ground
 *   layered    close to campus buildings and in their courtyards
 *   flowering  gardens: by the chapel, the garden walk and the smaller ponds
 *
 * Bushes:
 *   hedge      along the same wall, beyond the narrow trees, and before the terrace of the chapel
 *   tall       at the corners of campus buildings
 *   flowering  gardens
 *   rocky      banks of ponds
 *   grass      banks of ponds, and here and there on lawns
 *   round      by buildings, and on lawns
 *
 * Props:
 *   lamp       along the main roads of the campus and its footpaths
 *   bench      beside footpaths, facing them, and by ponds, facing the water
 *   signpost   where a footpath starts
 *   flowerbed  in front of the chapel
 *   rock       banks of ponds and streams
 *   fountain   one, on the lawn in the middle of the campus
 *   statue     one, by the library
 *
 * Bushes and props, other than lamps, only stand near campus buildings, which keeps the map light.
 *
 * None of this is on the maps. Things only go where they are clear of the mapped features and of each other, and what is
 * placed first gets the room.
 */

export type Spot<Kind> = { kind: Kind; x: number; z: number; scale: number; turn: number; shade: number }
export type Planting = { trees: Spot<TreeKind>[]; bushes: Spot<BushKind>[]; props: Spot<PropKind>[] }

/** Smallest and largest size, and how far it reaches from its middle at size 1, in world units. */
type Size = { from: number; to: number; reach: number }

const TREES: Record<TreeKind, Size> = {
  round: { from: 0.62, to: 0.95, reach: 1.4 },
  layered: { from: 0.7, to: 0.95, reach: 1.15 },
  narrow: { from: 0.72, to: 0.86, reach: 0.55 },
  spreading: { from: 0.72, to: 1, reach: 2.45 },
  flowering: { from: 0.6, to: 0.82, reach: 1.4 },
  orange: { from: 0.72, to: 0.92, reach: 1.15 },
}
const BUSHES: Record<BushKind, Size> = {
  round: { from: 0.55, to: 0.8, reach: 0.78 },
  tall: { from: 0.6, to: 0.8, reach: 0.68 },
  flowering: { from: 0.55, to: 0.75, reach: 0.8 },
  hedge: { from: 0.55, to: 0.55, reach: 0.4 },
  rocky: { from: 0.6, to: 0.8, reach: 0.8 },
  grass: { from: 0.55, to: 0.85, reach: 0.5 },
}
const PROPS: Record<PropKind, Size> = {
  bench: { from: 0.7, to: 0.7, reach: 0.55 },
  lamp: { from: 0.75, to: 0.75, reach: 0.25 },
  signpost: { from: 0.8, to: 0.8, reach: 0.5 },
  rock: { from: 0.5, to: 1, reach: 0.7 },
  flowerbed: { from: 0.7, to: 0.7, reach: 0.68 },
  fountain: { from: 1.3, to: 1.3, reach: 1 },
  statue: { from: 1.1, to: 1.1, reach: 0.5 },
}

/** Reference pixels in one world unit. */
const PX = 1 / SCALE
/** How near a campus building counts as campus, in reference pixels. */
const CAMPUS_REACH = 190
/** How near the walls of a campus building bushes and props have to be, in reference pixels. */
const PROP_REACH = 90
type Area = { from: MapPoint; to: MapPoint }
/** Corners of the lawn between Information Technology, Chaloem Prakiat and Humanities. */
const LAWN: Area = { from: [960, 760], to: [1100, 880] }
/** The one between the library and the great lake. */
const LIBRARY_LAWN: Area = { from: [1213, 452], to: [1315, 502] }

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

const footprintsOf = (id: string) => {
  const landmark = CAMPUS_BUILDINGS.find((b) => b.id === id)
  return (landmark?.footprints ?? []).flatMap((id) => BUILDINGS.filter((b) => b.id === id))
}
const middleOf = (points: MapPoint[]): MapPoint => [
  points.reduce((sum, p) => sum + p[0], 0) / points.length,
  points.reduce((sum, p) => sum + p[1], 0) / points.length,
]

type Step = { at: MapPoint; /** Across the line, to its left. */ side: MapPoint }

/** Points at even steps along a line, away from its ends. */
function stepsAlong(points: MapPoint[], step: number): Step[] {
  const steps: Step[] = []
  let due = step / 2
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const length = gap(a, b)
    const [dx, dy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    for (; due < length; due += step) steps.push({ at: [a[0] + dx * due, a[1] + dy * due], side: [-dy, dx] })
    due -= length
  }
  return steps
}

/** The place in an area that is furthest from every mapped feature. */
function mostOpen({ from, to }: Area): MapPoint {
  let best: { at: MapPoint; room: number } = { at: from, room: -Infinity }
  for (let x = from[0]; x <= to[0]; x += 6) {
    for (let y = from[1]; y <= to[1]; y += 6) {
      const room = Math.min(...Object.values(sampleGround(x, y)))
      if (room > best.room) best = { at: [x, y], room }
    }
  }
  return best.at
}

/** Whether a tree would stand between a ball court and the camera, which looks from the south. */
const hidesCourt = ([x, y]: MapPoint) =>
  COURTS.some(({ corner, size }) => x > corner[0] - 12 && x < corner[0] + size[0] + 12 && y > corner[1] && y < corner[1] + size[1] + 48)

/** The turn that points the front of a thing, its +z, along a direction on the map. */
const facing = ([dx, dy]: MapPoint) => Math.atan2(dx, dy)

let planting: Planting | null = null

/** Works out where everything goes, once. */
export function campusPlanting(): Planting {
  planting ??= plantCampus()
  return planting
}

function plantCampus(): Planting {
  const random = mulberry32(20260)
  const edge = mapOutline()
  const taken: { at: MapPoint; reach: number }[] = []
  const trees: Spot<TreeKind>[] = []
  const bushes: Spot<BushKind>[] = []
  const props: Spot<PropKind>[] = []
  const campusCorners = CAMPUS_BUILDINGS.flatMap((b) => footprintsOf(b.id).flatMap((f) => f.points))
  const onCampus = (p: MapPoint) => campusCorners.some((corner) => gap(corner, p) < CAMPUS_REACH)

  const campusWalls = CAMPUS_BUILDINGS.flatMap((b) => footprintsOf(b.id).flatMap((f) => stepsAlong([...f.points, f.points[0]], 10).map(({ at }) => at)))
  const byCampusBuilding = (p: MapPoint) => campusWalls.some((wall) => gap(wall, p) < PROP_REACH)

  /** Points along the fences, by square of the map. */
  const fences = new Map<string, MapPoint[]>()
  const squareOf = (x: number, y: number) => `${Math.floor(x / 20)},${Math.floor(y / 20)}`
  for (const fence of roadFences()) {
    for (const { from, to } of fence) {
      const steps = Math.ceil(gap(from, to) / 4)
      for (let i = 0; i <= steps; i++) {
        const p: MapPoint = [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]
        const square = squareOf(...p)
        fences.set(square, [...(fences.get(square) ?? []), p])
      }
    }
  }
  /** Whether a fence is within some reference pixels, at most 20. */
  const byFence = (at: MapPoint, within: number) =>
    [-20, 0, 20].some((dx) => [-20, 0, 20].some((dy) => fences.get(squareOf(at[0] + dx, at[1] + dy))?.some((p) => gap(p, at) < within)))

  /** Takes the room, unless something is in the way. `snug` lets things touch that much, as in a row. */
  function claim(at: MapPoint, reach: number, snug: number) {
    const rim = reach * PX * 0.8
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !pointInPolygon(at[0] + dx * rim, at[1] + dy * rim, edge))) return false
    if (keptClear(at, rim)) return false
    if (taken.some((other) => gap(other.at, at) < (other.reach + reach) * PX * snug)) return false
    taken.push({ at, reach })
    return true
  }
  function spot<Kind>(kind: Kind, at: MapPoint, scale: number, turn = random() * Math.PI * 2): Spot<Kind> {
    const [x, z] = toWorld(at)
    return { kind, x, z, scale, turn, shade: random() }
  }

  function tree(kind: TreeKind, at: MapPoint, { size = random(), snug = 1 } = {}) {
    const { from, to, reach: full } = TREES[kind]
    const scale = from + (to - from) * size
    const reach = full * scale
    const { road, water, building, paved } = sampleGround(...at)
    // Crowns may lean over a road a little, but not over a roof.
    if (road < Math.max(0.5, reach * 0.62) || water < 0.7 || building < reach * 0.95 + 0.25 || paved < Math.max(0.6, reach * 0.55) || hidesCourt(at)) return false
    // A crown may hang over a fence, but the trunk needs room.
    if (byFence(at, kind === 'narrow' ? 5 : 7) || blocksDoor(at, reach * PX * 0.8)) return false
    if (!claim(at, reach, snug)) return false
    trees.push(spot(kind, at, scale))
    return true
  }
  /** Whether something low is clear of the mapped features. */
  function clear(at: MapPoint, reach: number) {
    const { road, water, building, paved } = sampleGround(...at)
    return road > reach + 0.12 && water > reach + 0.15 && building > reach + 0.1 && paved > reach + 0.2 && !byFence(at, reach * PX + 1.5) && !blocksDoor(at, reach * PX)
  }
  function bush(kind: BushKind, at: MapPoint, { turn, snug = 0.9 }: { turn?: number; snug?: number } = {}) {
    const { from, to, reach } = BUSHES[kind]
    const scale = from + (to - from) * random()
    if (!byCampusBuilding(at) || !clear(at, reach * scale) || !claim(at, reach * scale, snug)) return false
    bushes.push(spot(kind, at, scale, turn))
    return true
  }
  function prop(kind: PropKind, at: MapPoint, { turn, snug = 1 }: { turn?: number; snug?: number } = {}) {
    const { from, to, reach } = PROPS[kind]
    const scale = from + (to - from) * random()
    // The lamps light the roads, so they stand all along them.
    if ((kind !== 'lamp' && !byCampusBuilding(at)) || !clear(at, reach * scale) || !claim(at, reach * scale, snug)) return false
    props.push(spot(kind, at, scale, turn))
    return true
  }

  /** Bushes set by hand, which need no campus building nearby. */
  function shrub(kind: BushKind, at: MapPoint, turn?: number) {
    const { from, to, reach } = BUSHES[kind]
    const scale = (from + to) / 2
    if (clear(at, reach * scale) && claim(at, reach * scale, 0.6)) bushes.push(spot(kind, at, scale, turn))
  }

  // The front garden of the chapel: a hedge before the terrace, with a round bush on both sides. Then the terrace
  // itself, which takes its own room.
  for (const { at, along, out } of DOORS.filter((door) => door.building === CHAPEL.footprint)) {
    const before = (across: number, away: number): MapPoint => [at[0] + along[0] * across + out[0] * away, at[1] + along[1] * across + out[1] * away]
    for (const across of [-9.5, 0, 9.5]) shrub('hedge', before(across, 30), facing(out))
    for (const across of [-21, 21]) shrub('round', before(across, 31))
    for (const across of [-34, 34]) prop('flowerbed', before(across, 20))
    taken.push({ at: before(0, 13), reach: 2.6 })
  }
  // The Faculty of Law: the steps before its porch, hedges at the foot of the arches, and a row of narrow trees by the
  // drive, to the right of the porch as seen from there.
  for (const { at, along, out } of DOORS.filter((door) => door.building === LAW.footprint)) {
    const before = (across: number, away: number): MapPoint => [at[0] + along[0] * across + out[0] * away, at[1] + along[1] * across + out[1] * away]
    for (const across of [-24, -8, 8, 24]) taken.push({ at: before(across, 2), reach: 1.2 })
    for (const s of [-1, 1]) for (const across of [41, 50.5, 60, 69.5]) shrub('hedge', before(across * s, -4.5), facing(out))
    for (let i = 0; i < 5; i++) tree('narrow', before(-54 - i * 8.5, 14), { size: 0.7, snug: 0.6 })
  }
  // The library: bushes in the raised beds beside its steps, and trees where the front steps back.
  const facingFrom = (plot: Plot, out: MapPoint) => facing(alongPlot(plot, out))
  for (const x of [-34, -22]) taken.push({ at: onPlot(LIBRARY, [x, 88]), reach: 0.5 })
  for (const s of [-1, 1]) {
    for (const [across, kind] of [[18, 'tall'], [24.5, 'flowering']] as const) shrub(kind, onPlot(LIBRARY, [-28 + s * across, 78.5]))
  }
  for (const x of [-82, -68, 11, 25]) tree('narrow', onPlot(LIBRARY, [x, 74]), { size: 0.6 })
  for (const x of [-140, -121, -102, 44, 64, 84]) shrub('hedge', onPlot(LIBRARY, [x, 78]), facingFrom(LIBRARY, [0, 1]))
  // The Pentecost Building: narrow trees and hedges along the road on its east side.
  for (const [x, y] of [[74, 0.5], [-7, 94]] as MapPoint[]) taken.push({ at: onPlot(GRADUATE, [x, y]), reach: 1.4 })
  for (const s of [-1, 1]) {
    for (const y of [31, 45, 59]) {
      tree('narrow', onPlot(GRADUATE, [65, y * s]), { size: 0.4 })
      shrub('hedge', onPlot(GRADUATE, [61.5, (y + 7) * s]), facingFrom(GRADUATE, [1, 0]))
    }
  }
  tree('flowering', onPlot(GRADUATE, [38, 103]), { size: 0.5 })
  // The Office of the President: a bed of shrubs below its name, and trees north of that. The canopy stays clear.
  for (const x of [-56, -70]) taken.push({ at: onPlot(PRESIDENT, [x, -21]), reach: 1.7 })
  for (const [y, kind] of [[-42, 'grass'], [-48, 'flowering'], [-55, 'grass'], [-61, 'round']] as const) shrub(kind, onPlot(PRESIDENT, [-55, y]))
  for (const y of [-70, -84]) tree('layered', onPlot(PRESIDENT, [-60, y]), { size: 0.4 })
  // Student Development: the big tree in its courtyard, which stands in the paving, and trees on the lawn by the road.
  trees.push(spot('round', onPlot(STUDENTS, [2, 42]), 0.95))
  for (const y of [18, 34, 50]) tree('layered', onPlot(STUDENTS, [66 + y * 0.05, y]), { size: 0 })
  for (const x of [-49, -20]) shrub('flowering', onPlot(STUDENTS, [x, 73]))
  for (const y of [-20, 4, 28, 52]) tree('round', onPlot(STUDENTS, [-70, y]), { size: 0.5 })
  // The arena: rows of tall trees outside its ring road, south of it and to its north-west, and a bush by the stone with
  // its name. In degrees clockwise from east.
  for (const degrees of [58, 65, 72, 79, 101, 108, 115, 122, 213, 220, 227, 234, 241, 248]) {
    const a = (degrees * Math.PI) / 180
    tree('narrow', onPlot(ARENA, [Math.cos(a) * (ARENA_OUTLINE.ring[0] + 12), Math.sin(a) * (ARENA_OUTLINE.ring[1] + 12)]), { size: 0.7, snug: 0.6 })
  }
  shrub('round', onPlot(ARENA, [-112, -48]))
  // V Community. Those in the beds of its car park and by the bridge stand in the paving, so they need no lawn around them.
  for (const [kind, x, y, scale] of V_COMMUNITY_TREES.paved) {
    trees.push(spot(kind, [x, y], scale))
    taken.push({ at: [x, y], reach: TREES[kind].reach * scale })
  }
  for (const [kind, x, y, size] of V_COMMUNITY_TREES.garden) tree(kind, [x, y], { size, snug: 0.62 })
  // The flagpole stands clear.
  taken.push({ at: FLAGPOLE, reach: 1.6 })

  // Focal points.
  for (const id of ['circle-small', 'circle-east', 'circle-law']) {
    const ring = ROADS.find((road) => road.id === id)
    if (!ring) continue
    const centre = middleOf(ring.points.slice(1))
    const room = gap(centre, ring.points[0]) - ring.width / 2
    if (!tree('orange', centre, { size: room > 30 ? 1 : 0 })) continue
    // A wide roundabout has room for a ring of flowers around it.
    for (let i = 0; i < 6 && room > 40; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3
      bush('flowering', [centre[0] + Math.cos(a) * 24, centre[1] + Math.sin(a) * 24])
    }
  }

  // Doors, with a narrow tree on both sides and a hedge along the wall beyond them.
  for (const { id } of CAMPUS_BUILDINGS.filter((b) => !PLOTS.some(({ footprint }) => b.footprints.includes(footprint)))) {
    const footprints = new Set(footprintsOf(id).map((f) => f.id))
    for (const { at, along, out } of DOORS.filter((door) => footprints.has(door.building))) {
      const beside = (across: number, away: number): MapPoint => [
        at[0] + along[0] * across + out[0] * away,
        at[1] + along[1] * across + out[1] * away,
      ]
      // As close to the wall as there is room.
      for (const across of [-13, 13]) [7, 8, 9].some((away) => tree('narrow', beside(across, away), { size: 0.5 }))
      const piece = HEDGE_LENGTH * BUSHES.hedge.from * PX
      for (const side of [-1, 1]) {
        for (let n = 0; n < 3; n++) {
          const across = 13 + 11 + piece * n
          // Past the end of the wall, there is nothing to stand against.
          const besideWall = sampleGround(...beside((across + piece / 2) * side, 5.5)).building < 0.75
          if (!besideWall || !bush('hedge', beside(across * side, 5.5), { turn: facing(out), snug: 0.6 })) break
        }
      }
      if (id === 'chapel') {
        for (const across of [-44, 44]) [24, 30, 36].some((away) => tree('orange', beside(across, away)))
      }
    }
  }

  prop('statue', mostOpen(LIBRARY_LAWN), { turn: 0 })
  const middle = mostOpen(LAWN)
  if (prop('fountain', middle)) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5
      const [dx, dy] = [Math.cos(a), Math.sin(a)]
      prop('bench', [middle[0] + dx * 24, middle[1] + dy * 24], { turn: facing([-dx, -dy]) })
    }
  }

  // Lamps, benches and shade along the footpaths, with a signpost at the start.
  for (const road of ROADS.filter((r) => r.kind === 'path' && r.id !== 'walk-basketball' && r.id !== 'walk-volleyball' && r.id !== 'walk-pond')) {
    for (const { at, side } of stepsAlong(road.points, 12).slice(0, 4)) {
      if ([1, -1].some((s) => prop('signpost', [at[0] + side[0] * 10 * s, at[1] + side[1] * 10 * s], { turn: facing([side[0] * -s, side[1] * -s]) }))) break
    }
    stepsAlong(road.points, 62).forEach(({ at, side }, i) => {
      const s = i % 2 ? 1 : -1
      prop('lamp', [at[0] + side[0] * 7 * s, at[1] + side[1] * 7 * s])
      prop('bench', [at[0] - side[0] * 9.5 * s, at[1] - side[1] * 9.5 * s], { turn: facing([side[0] * s, side[1] * s]) })
    })
    // Trees along this one would hide the ball courts.
    if (road.id === 'walk-courts') continue
    stepsAlong(road.points, 64).forEach(({ at, side }, i) => {
      for (const s of i % 2 ? [1, -1] : [-1, 1]) {
        if (tree('spreading', [at[0] + side[0] * 26 * s, at[1] + side[1] * 26 * s], { size: random() * 0.5 })) break
      }
    })
  }

  // Around the ponds of the campus.
  for (const pond of PONDS) {
    const centre = middleOf(pond.points)
    const smooth = smoothLoop(pond.points)
    const bank = (step: number) =>
      stepsAlong([...smooth, smooth[0]], step)
        .filter(({ at }) => onCampus(at))
        .map(({ at, side }) => {
          const s = (at[0] - centre[0]) * side[0] + (at[1] - centre[1]) * side[1] > 0 ? 1 : -1
          const out: MapPoint = [side[0] * s, side[1] * s]
          return { out, from: (away: number): MapPoint => [at[0] + out[0] * away, at[1] + out[1] * away] }
        })
    for (const { out, from } of bank(130)) prop('bench', from(11), { turn: facing([-out[0], -out[1]]) })
    for (const { from } of bank(190)) tree('spreading', from(27))
    for (const { from } of bank(23)) {
      const roll = random()
      const away = 7 + random() * 5
      if (roll < 0.2) bush('grass', from(away))
      else if (roll < 0.32) bush('rocky', from(away + 2))
      else if (roll < 0.42) prop('rock', from(away))
    }
  }

  // Trees in rows along the main roads of the campus, and lamps between them.
  for (const road of ROADS.filter((r) => r.kind === 'main' && !r.id.startsWith('circle'))) {
    stepsAlong(road.points, 88).forEach(({ at, side }, i) => {
      if (!onCampus(at)) return
      const s = i % 2 ? 1 : -1
      const away = (road.width / 2 + 4) * s
      prop('lamp', [at[0] + side[0] * away, at[1] + side[1] * away])
    })
    for (const { at, side } of stepsAlong(road.points, 88)) {
      if (!onCampus(at)) continue
      const away = road.width / 2 + 15
      for (const s of [1, -1]) {
        if (random() < 0.72) tree('round', [at[0] + side[0] * away * s, at[1] + side[1] * away * s], { size: 0.2 + random() * 0.5, snug: 1.2 })
      }
    }
  }

  // Tall bushes at the corners of the campus buildings.
  for (const { id } of CAMPUS_BUILDINGS) {
    for (const { points } of footprintsOf(id)) {
      const centre = middleOf(points)
      for (const corner of points) {
        const far = gap(corner, centre)
        const [dx, dy] = [(corner[0] - centre[0]) / far, (corner[1] - centre[1]) / far]
        if (random() < 0.4) bush('tall', [corner[0] + dx * 8, corner[1] + dy * 8])
      }
    }
  }

  // Everything else grows where it likes, in loose groves.
  const chapel = middleOf(footprintsOf('chapel')[0].points)
  const gardenWalk = ROADS.find((road) => road.id === 'walk-garden')?.points ?? []
  const smallPonds = PONDS.filter((pond) => pond.id !== 'great-lake').flatMap((pond) => pond.points)
  const near = (points: MapPoint[], p: MapPoint, reach: number) => points.some((q) => gap(q, p) < reach)

  const step = 25
  for (let gy = MAP_Y + step; gy < MAP_Y + MAP_H - 14; gy += step) {
    for (let gx = MAP_X + step; gx < MAP_X + MAP_W - 14; gx += step) {
      const at: MapPoint = [gx + (random() - 0.5) * step * 0.9, gy + (random() - 0.5) * step * 0.9]
      const [x, y] = at
      const [roll, pick, low] = [random(), random(), random()]
      const { water, building } = sampleGround(x, y)
      const grove = 0.5 + 0.5 * Math.sin(x * 0.0123 + 1.3) * Math.cos(y * 0.0147 - 0.6) + 0.22 * Math.sin(x * 0.041 + y * 0.033)
      const campus = onCampus(at)
      const garden = gap(chapel, at) < 110 || near(gardenWalk, at, 75) || (campus && near(smallPonds, at, 60))
      const yard = campus && building < 3.4

      let kind: TreeKind
      if (garden && pick < 0.55) kind = 'flowering'
      else if (yard && pick < 0.75) kind = 'layered'
      else if (campus) kind = pick < 0.68 ? 'round' : pick < 0.86 ? 'layered' : 'spreading'
      else kind = pick < 0.68 ? 'round' : pick < 0.88 ? 'layered' : 'spreading'

      // Few trees on the lawns of the campus, which leaves the buildings in view, and small groves around it.
      const chance = campus
        ? 0.01 + Math.max(0, grove - 0.55) * 0.24 + (water < 2.4 ? 0.07 : 0) + (garden || yard ? 0.08 : 0)
        : 0.02 + Math.max(0, grove - 0.55) * 0.26 + (water < 2.4 ? 0.04 : 0)
      if (roll < chance && tree(kind, at)) continue

      if (garden) {
        if (low < 0.16) bush('flowering', at)
      } else if (yard) {
        if (low < 0.12) bush('round', at)
        else if (low < 0.15) bush('grass', at)
      } else if (low < (campus ? 0.035 : 0.014)) bush(low < 0.007 ? 'grass' : 'round', at)
      else if (water < 2 && low > 0.95) prop('rock', at)
    }
  }
  return { trees, bushes, props }
}
