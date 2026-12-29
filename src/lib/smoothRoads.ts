import type { MapPoint, Road } from '../data/types'

/*
 * The roads are traced as straight pieces. This turns each bend into a curve, without moving the road from where the
 * map has it by more than a little. Roads that end on another one are moved along with its curve, so that the two still
 * meet. All lengths are in reference pixels.
 */

/** How far before and after a bend its curve begins, at most. */
const REACH = 60
/** The furthest a curve may pass from the corner it rounds, about 2.5 metres. */
const MAX_OFF = 7
/** How much of a turn one straight piece of a curve takes, in radians. */
const PIECE = 0.09
/** Ends this close together belong to roads that carry on from each other. */
const SAME = 3.5

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])
const towards = (a: MapPoint, b: MapPoint, d: number): MapPoint => {
  const share = d / (gap(a, b) || 1)
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]
}

/** The nearest spot to `p` on the straight piece from `a` to `b`. */
export function nearestOn(p: MapPoint, a: MapPoint, b: MapPoint): MapPoint {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return [a[0] + dx * t, a[1] + dy * t]
}

/**
 * A line with its bends rounded. Where the road carries on as another one, `before` and `after` are the next points of
 * those, and the line stops halfway round the bend between the two.
 */
function curved(points: MapPoint[], before?: MapPoint, after?: MapPoint): MapPoint[] {
  const line = [...(before ? [before] : []), ...points, ...(after ? [after] : [])]
  const smooth: MapPoint[] = before ? [] : [points[0]]
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b, c] = [line[i - 1], line[i], line[i + 1]]
    const turn = Math.abs(
      Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])),
    )
    // A curve that reaches this far passes `MAX_OFF` inside its corner.
    const within = (MAX_OFF * 2) / Math.max(Math.sin(turn / 2), 0.01)
    // Only half of a piece is there for the bend at each of its ends, but all of it where the road stops.
    const room = gap(a, b) / (i === 1 && !before ? 1 : 2)
    const onward = gap(b, c) / (i === line.length - 2 && !after ? 1 : 2)
    const reach = Math.min(REACH, within, room, onward)
    const pieces = Math.max(4, 2 * Math.ceil(turn / PIECE / 2))
    if (reach < 1 || turn < PIECE / 2) {
      smooth.push(b)
      continue
    }
    const [from, to] = [towards(b, a, reach), towards(b, c, reach)]
    const start = before && i === 1 ? pieces / 2 : 0
    const stop = after && i === line.length - 2 ? pieces / 2 : pieces
    for (let k = start; k <= stop; k++) {
      const t = k / pieces
      const mix = (n: 0 | 1) => (1 - t) ** 2 * from[n] + 2 * t * (1 - t) * b[n] + t * t * to[n]
      smooth.push([mix(0), mix(1)])
    }
  }
  if (!after) smooth.push(points[points.length - 1])
  // Two curves on a short piece meet in the middle of it.
  return smooth.filter((p, i) => i === 0 || gap(p, smooth[i - 1]) > 0.5)
}

/** An end of a road, moved onto the middle of the road that it stops on or beside. */
function tied(end: MapPoint, own: Road, others: Road[]): MapPoint {
  let best: { at: MapPoint; far: number } | null = null
  for (const { kind, width, points } of others) {
    // A footpath may stop at a road, but no road stops at a footpath.
    if (kind === 'path' && own.kind !== 'path') continue
    const [first, last] = [points[0], points[points.length - 1]]
    if (gap(first, last) > SAME && Math.min(gap(end, first), gap(end, last)) < SAME) continue
    const reach = own.kind === 'path' ? width / 2 : (width + own.width) / 2 + 0.5
    for (let i = 1; i < points.length; i++) {
      const at = nearestOn(end, points[i - 1], points[i])
      const far = gap(end, at)
      if (far < reach && (!best || far < best.far)) best = { at, far }
    }
  }
  return best?.at ?? end
}

/** Where a road ends at the end of just one other: the spot between the two, and the next point of the other. */
function carriesOn(end: MapPoint, own: Road, roads: Road[]) {
  const met = roads.flatMap((road) => {
    if (road === own || (road.kind === 'path') !== (own.kind === 'path')) return []
    const { points } = road
    return [points, [...points].reverse()].filter((line) => gap(line[0], end) <= SAME).map(([at, next]) => ({ at, next }))
  })
  if (met.length !== 1) return null
  const [{ at, next }] = met
  return { at: [(end[0] + at[0]) / 2, (end[1] + at[1]) / 2] as MapPoint, next }
}

/** Curves the bends of the roads. Those in `laid` are curved already, and only there to be joined. */
export function smoothRoads(roads: Road[], laid: Road[] = []): Road[] {
  const bent = roads.map((road) => ({ ...road, points: curved(road.points) }))
  return roads.map((road, own) => {
    const { points } = road
    const [first, last] = [points[0], points[points.length - 1]]
    if (gap(first, last) < SAME) return bent[own]
    const others = [...laid, ...bent.filter((_, i) => i !== own)]
    const finish = (end: MapPoint) => {
      const at = tied(end, road, others)
      const onward = at === end ? carriesOn(end, road, roads) : null
      return { at: onward?.at ?? at, next: onward?.next }
    }
    const [from, to] = [finish(first), finish(last)]
    return { ...road, points: curved([from.at, ...points.slice(1, -1), to.at], from.next, to.next) }
  })
}
