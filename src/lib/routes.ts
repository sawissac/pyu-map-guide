import { LANDMARKS, PLOTS, TRACK } from '../data/campus'
import { ROADS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { onPlot } from './outlines'
import { BUILDINGS } from './plainBuildings'

/*
 * Walking routes over the roads and paths of the map. The roads are drawn as separate lines, so they are first tied
 * together where they cross or nearly touch. Every junction gets a fixed name, such as A4: a letter for the part of
 * the map and a number within it.
 */

/** Metres on the ground per reference pixel, from the OpenStreetMap fit. */
const METRES = 0.3768
const METRES_PER_MINUTE = 80

/** A road that ends this close to another one joins it, in reference pixels. */
const REACH = 18
/** Junctions closer than this count as one, such as all the arms of a roundabout. */
const SAME_JUNCTION = 49

type Node = { at: MapPoint; links: { to: number; length: number }[]; junction?: string }
export type Junction = { id: string; at: MapPoint }

const distance = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])

function nearestOn(p: MapPoint, a: MapPoint, b: MapPoint): MapPoint {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return [a[0] + dx * t, a[1] + dy * t]
}

function crossing(a: MapPoint, b: MapPoint, c: MapPoint, d: MapPoint): MapPoint | null {
  const rx = b[0] - a[0]
  const ry = b[1] - a[1]
  const sx = d[0] - c[0]
  const sy = d[1] - c[1]
  const cross = rx * sy - ry * sx
  if (Math.abs(cross) < 1e-9) return null
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / cross
  const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / cross
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return [a[0] + rx * t, a[1] + ry * t]
}

/** The highway is left out: people cross it by the tunnel on the road to Law, which is a road of its own here. */
const WALKABLE = ROADS.filter((road) => road.kind !== 'highway')

type Side = { a: MapPoint; b: MapPoint; road: string; cuts: MapPoint[] }

function buildNetwork() {
  const nodes: Node[] = []
  const nodeAt = (p: MapPoint) => {
    const known = nodes.findIndex((n) => distance(n.at, p) < 1.5)
    if (known >= 0) return known
    nodes.push({ at: p, links: [] })
    return nodes.length - 1
  }
  const link = (a: number, b: number) => {
    if (a === b || nodes[a].links.some((l) => l.to === b)) return
    const length = distance(nodes[a].at, nodes[b].at)
    nodes[a].links.push({ to: b, length })
    nodes[b].links.push({ to: a, length })
  }

  const sides: Side[] = WALKABLE.flatMap((road) =>
    road.points.slice(1).map((b, i) => ({ a: road.points[i], b, road: road.id, cuts: [] })),
  )
  sides.forEach((one, i) => {
    for (const other of sides.slice(i + 1)) {
      if (one.road === other.road) continue
      const p = crossing(one.a, one.b, other.a, other.b)
      if (!p) continue
      one.cuts.push(p)
      other.cuts.push(p)
    }
  })

  /** Loose ends, tied to the nearest road that is not their own. */
  const ties: [MapPoint, MapPoint][] = []
  for (const road of WALKABLE) {
    for (const end of [road.points[0], road.points[road.points.length - 1]]) {
      let best: { side: Side; p: MapPoint; d: number } | null = null
      for (const side of sides) {
        if (side.road === road.id) continue
        const p = nearestOn(end, side.a, side.b)
        const d = distance(p, end)
        if (d <= REACH && (!best || d < best.d)) best = { side, p, d }
      }
      if (!best) continue
      best.side.cuts.push(best.p)
      ties.push([end, best.p])
    }
  }

  /** Where each landmark meets the network: its door, and the nearest spot on a road. */
  const doors = new Map<string, { door: MapPoint; stop: MapPoint }>()
  const mainland = reachableSides(sides, ties)
  for (const landmark of LANDMARKS) {
    let best: { side: Side; p: MapPoint; door: MapPoint; d: number } | null = null
    for (const door of wallPoints(landmark.id)) {
      for (const side of mainland) {
        const p = nearestOn(door, side.a, side.b)
        const d = distance(p, door)
        if (!best || d < best.d) best = { side, p, door, d }
      }
    }
    if (!best) continue
    best.side.cuts.push(best.p)
    doors.set(landmark.id, { door: best.door, stop: best.p })
  }

  for (const side of sides) {
    const stops = [side.a, ...side.cuts, side.b].sort((p, q) => distance(side.a, p) - distance(side.a, q)).map(nodeAt)
    for (let i = 1; i < stops.length; i++) link(stops[i - 1], stops[i])
  }
  for (const [a, b] of ties) link(nodeAt(a), nodeAt(b))

  return { nodes, nodeAt, doors, junctions: nameJunctions(nodes, nodeAt(doors.get('sr')?.stop ?? [0, 0])) }
}

/** Points around a landmark that a door could be at. */
function wallPoints(id: string): MapPoint[] {
  // The way in to the track, on the side of the campus road.
  if (id === 'sport-field') return [[TRACK.centre[0] + 86, TRACK.centre[1] + TRACK.halfStraight + 44]]
  const landmark = LANDMARKS.find((l) => l.id === id)
  // Where the doors are known, one of those.
  const known = PLOTS.filter((plot) => landmark?.footprints.includes(plot.footprint)).flatMap((plot) => plot.doors.map(({ at }) => onPlot(plot, at)))
  if (known.length > 0) return known
  const main = BUILDINGS.find((b) => b.id === landmark?.footprints[0])
  if (!main) return []
  return main.points.flatMap((a, i) => {
    const b = main.points[(i + 1) % main.points.length]
    return [0.25, 0.5, 0.75].map((t): MapPoint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  })
}

/** Sides joined to the library's road. Lanes that only connect beyond the map's edge would lead nowhere. */
function reachableSides(sides: Side[], ties: [MapPoint, MapPoint][]): Side[] {
  const groups = new Map(WALKABLE.map((road) => [road.id, road.id]))
  const root = (id: string): string => {
    const up = groups.get(id)
    return up === undefined || up === id ? id : root(up)
  }
  const join = (a: string, b: string) => groups.set(root(a), root(b))
  const touching = (p: MapPoint) => sides.filter((s) => distance(nearestOn(p, s.a, s.b), p) < 0.5).map((s) => s.road)
  for (const side of sides) for (const cut of side.cuts) touching(cut).forEach((road) => join(road, side.road))
  for (const [a, b] of ties) {
    const all = [...touching(a), ...touching(b)]
    all.forEach((road) => join(road, all[0]))
  }
  const home = root('avenue-east')
  return sides.filter((side) => root(side.road) === home)
}

/** Part of the map a junction is in: north campus, south campus, the lake side, and east of the highway. */
const zoneOf = ([x, y]: MapPoint) => (x >= 1890 ? 'D' : x >= 1130 ? 'C' : y >= 860 ? 'B' : 'A')

function nameJunctions(nodes: Node[], home: number): Junction[] {
  const seen = new Set([home])
  const queue = [home]
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    for (const { to } of nodes[next].links) {
      if (seen.has(to)) continue
      seen.add(to)
      queue.push(to)
    }
  }
  const groups: number[][] = []
  nodes.forEach((node, i) => {
    if (node.links.length < 3 || !seen.has(i)) return
    const group = groups.find((g) => distance(nodes[g[0]].at, node.at) < SAME_JUNCTION)
    if (group) group.push(i)
    else groups.push([i])
  })
  const spots = groups.map((group): { group: number[]; at: MapPoint } => {
    const middle: MapPoint = [0, 1].map((k) => group.reduce((sum, i) => sum + nodes[i].at[k], 0) / group.length) as MapPoint
    return { group, at: middle }
  })
  const count: Record<string, number> = {}
  const late = ({ at }: { at: MapPoint }) =>
    Number(WALKABLE.some((road) => road.late && road.points.slice(1).some((b, i) => distance(nearestOn(at, road.points[i], b), at) < 4)))
  // Reading order: rows from the north, each from the west.
  spots.sort((p, q) => late(p) - late(q) || Math.round(p.at[1] / 160) - Math.round(q.at[1] / 160) || p.at[0] - q.at[0])
  return spots.map(({ group, at }) => {
    const zone = zoneOf(at)
    count[zone] = (count[zone] ?? 0) + 1
    const id = `${zone}${count[zone]}`
    for (const i of group) nodes[i].junction = id
    return { id, at }
  })
}

const network = buildNetwork()

export const JUNCTIONS: Junction[] = [...network.junctions].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))

/**
 * A saved junction is the one at the same spot. Adding a road can give it another name, and correcting one can move it a
 * little. No two are this close together.
 */
const SAME_SPOT = 18
export const junctionAt = (p: MapPoint): Junction | undefined => JUNCTIONS.find(({ at }) => distance(at, p) < SAME_SPOT)

/** How far beside the middle of a path a press still counts, in reference pixels. */
const PATH_REACH = 17

/** The two ends of the piece of path under a press, with how far each is from it. Null away from any path. */
function pieceUnder(p: MapPoint): [node: number, away: number][] | null {
  const { nodes } = network
  let nearest = PATH_REACH
  let piece: [number, number][] | null = null
  nodes.forEach((node, i) => {
    for (const { to } of node.links) {
      if (to < i) continue
      const spot = nearestOn(p, node.at, nodes[to].at)
      const d = distance(spot, p)
      if (d >= nearest) continue
      nearest = d
      piece = [[i, distance(spot, node.at)], [to, distance(spot, nodes[to].at)]]
    }
  })
  return piece
}

/** The first junction on the way out from some nodes, each that far away already. Never by way of `shut`. */
function firstJunction(from: [node: number, away: number][], shut: number[] = []): string | null {
  const { nodes } = network
  const reached = new Map(from)
  // Always on from the nearest spot reached so far.
  const done = new Set(shut)
  for (;;) {
    let here = -1
    for (const [i, d] of reached) if (!done.has(i) && (here < 0 || d < (reached.get(here) ?? Infinity))) here = i
    if (here < 0) return null
    const { junction, links } = nodes[here]
    if (junction) return junction
    done.add(here)
    const walked = reached.get(here) ?? 0
    for (const { to, length } of links) {
      if (walked + length < (reached.get(to) ?? Infinity)) reached.set(to, walked + length)
    }
  }
}

/** Junction to use for a press on the map: the nearest one along the path under it. Null away from any path. */
export function junctionNear(p: MapPoint): string | null {
  const piece = pieceUnder(p)
  return piece && firstJunction(piece)
}

/** The junctions at either end of the stretch of path under a press, the nearest first. One where it is a dead end. */
export function junctionsAround(p: MapPoint): string[] {
  const piece = pieceUnder(p)
  if (!piece) return []
  const [a, b] = piece
  const ends = [firstJunction(piece), firstJunction([a], [b[0]]), firstJunction([b], [a[0]])]
  return [...new Set(ends.filter((end) => end !== null))]
}

export type RouteStop = {
  /** Name of the junction. */
  id: string
  at: MapPoint
  turn: 'left' | 'right' | 'straight'
  /** Metres walked to get here from the start. */
  after: number
}

export type Route = {
  from: string
  to: string
  /** Along the roads, from the first to the last. */
  line: MapPoint[]
  /** Short walks between a door and the road. Empty when the route starts or ends at a junction. */
  walks: [MapPoint, MapPoint][]
  start: MapPoint
  end: MapPoint
  stops: RouteStop[]
  metres: number
  minutes: number
}

function placeOf(id: string | MapPoint): { node: number; door: MapPoint | null } | null {
  if (typeof id !== 'string') {
    let node = -1
    network.nodes.forEach(({ at, links }, i) => {
      if (links.length > 0 && (node < 0 || distance(at, id) < distance(network.nodes[node].at, id))) node = i
    })
    return node < 0 ? null : { node, door: id }
  }
  const door = network.doors.get(id)
  if (door) return { node: network.nodeAt(door.stop), door: door.door }
  const node = network.nodes.findIndex((n) => n.junction === id)
  return node < 0 ? null : { node, door: null }
}

/**
 * Dijkstra's algorithm. The network is small enough for a plain search of the open list. With junctions to pass, a spot
 * is a node together with how many of them are behind it, so that any arm of a wide junction counts as passing it.
 */
function shortest(from: number, to: number, via: readonly string[]): number[] | null {
  const { nodes } = network
  const n = nodes.length
  const best = new Array<number>(n * (via.length + 1)).fill(Infinity)
  const back = new Array<number>(best.length).fill(-1)
  /** The spot at a node, once the junction there has been counted. */
  const spotAt = (node: number, passed: number) => (nodes[node].junction !== undefined && nodes[node].junction === via[passed] ? passed + 1 : passed) * n + node
  const start = spotAt(from, 0)
  const goal = via.length * n + to
  const open = new Set([start])
  best[start] = 0
  while (open.size > 0) {
    let here = -1
    for (const i of open) if (here < 0 || best[i] < best[here]) here = i
    if (here === goal) break
    open.delete(here)
    for (const { to: next, length } of nodes[here % n].links) {
      const spot = spotAt(next, Math.floor(here / n))
      const total = best[here] + length
      if (total >= best[spot]) continue
      best[spot] = total
      back[spot] = here
      open.add(spot)
    }
  }
  if (best[goal] === Infinity) return null
  const path = [goal]
  while (path[0] !== start) path.unshift(back[path[0]])
  return path.map((spot) => spot % n)
}

/** Rounds each bend, so the line flows round corners. */
function rounded(points: MapPoint[]): MapPoint[] {
  const out: MapPoint[] = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
    const before = Math.min(12, distance(a, b) / 2) / (distance(a, b) || 1)
    const after = Math.min(12, distance(b, c) / 2) / (distance(b, c) || 1)
    const p: MapPoint = [b[0] + (a[0] - b[0]) * before, b[1] + (a[1] - b[1]) * before]
    const q: MapPoint = [b[0] + (c[0] - b[0]) * after, b[1] + (c[1] - b[1]) * after]
    for (let k = 0; k <= 4; k++) {
      const t = k / 4
      const mix = (n: 0 | 1) => (1 - t) ** 2 * p[n] + 2 * t * (1 - t) * b[n] + t * t * q[n]
      out.push([mix(0), mix(1)])
    }
  }
  out.push(points[points.length - 1])
  return out.filter((p, i) => i === 0 || distance(p, out[i - 1]) > 0.2)
}

/** Point a given distance along a line, counted from its start. */
function along(points: MapPoint[], goal: number): MapPoint {
  let left = Math.max(0, goal)
  for (let i = 1; i < points.length; i++) {
    const length = distance(points[i - 1], points[i])
    if (left <= length && length > 0) {
      const t = left / length
      return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t]
    }
    left -= length
  }
  return points[points.length - 1]
}

function turnAt(points: MapPoint[], enter: number, leave: number): RouteStop['turn'] {
  const heading = (a: MapPoint, b: MapPoint) => Math.atan2(b[1] - a[1], b[0] - a[0])
  const before = heading(along(points, enter - 34), along(points, enter))
  const after = heading(along(points, leave), along(points, leave + 34))
  const turn = ((after - before + Math.PI * 3) % (Math.PI * 2)) - Math.PI
  if (Math.abs(turn) < 0.6) return 'straight'
  // y runs down the map, so a growing angle turns clockwise.
  return turn > 0 ? 'right' : 'left'
}

/** The route's junctions, each once. A walk can cross a wide junction twice, but its name goes on the map once. */
export function junctionsAlong(route: Route) {
  return route.stops.filter((stop, i) => route.stops.findIndex(({ id }) => id === stop.id) === i)
}

/**
 * Shortest walk between two landmarks or junctions, or null when there is none. It passes the junctions of `via` in their
 * order. An end that the network does not know, such as a building without a 3D model, is given a place in `places`.
 */
export function findRoute(from: string, to: string, via: readonly string[] = [], places: Record<string, MapPoint> = {}): Route | null {
  const a = placeOf(from) ?? (places[from] ? placeOf(places[from]) : null)
  const b = placeOf(to) ?? (places[to] ? placeOf(places[to]) : null)
  if (!a || !b || from === to) return null
  const path = shortest(a.node, b.node, via)
  if (!path) return null

  const points = path.map((i) => network.nodes[i].at)
  const reached: number[] = [0]
  for (let i = 1; i < points.length; i++) reached.push(reached[i - 1] + distance(points[i - 1], points[i]))

  // A junction can be several nodes in a row, one for each arm the route touches.
  const groups: { id: string; first: number; last: number }[] = []
  path.forEach((node, i) => {
    const id = network.nodes[node].junction
    if (!id || id === from || id === to) return
    const last = groups[groups.length - 1]
    if (last?.id === id) last.last = i
    else groups.push({ id, first: i, last: i })
  })
  const stops = groups.map(({ id, first, last }) => ({
    id,
    at: along(points, (reached[first] + reached[last]) / 2),
    turn: turnAt(points, reached[first], reached[last]),
    after: Math.round((((reached[first] + reached[last]) / 2) * METRES) / 5) * 5,
  }))

  const start = a.door ?? points[0]
  const end = b.door ?? points[points.length - 1]
  const walks: [MapPoint, MapPoint][] = []
  if (a.door) walks.push([a.door, points[0]])
  if (b.door) walks.push([points[points.length - 1], b.door])
  const pixels = reached[reached.length - 1] + walks.reduce((sum, [p, q]) => sum + distance(p, q), 0)
  const metres = Math.max(5, Math.round((pixels * METRES) / 5) * 5)
  return {
    from,
    to,
    line: points.length > 2 ? rounded(points) : points,
    walks,
    start,
    end,
    stops,
    metres,
    minutes: Math.max(1, Math.round(metres / METRES_PER_MINUTE)),
  }
}
