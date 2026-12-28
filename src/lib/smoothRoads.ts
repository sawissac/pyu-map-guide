import type { MapPoint, Road } from '../data/types'

/*
 * The roads are traced as straight pieces. This turns each bend into a curve, without moving the road from where the
 * map has it by more than a little. Where another road joins at or near a bend, the curve is pulled in, so that the two
 * still meet. All lengths are in reference pixels.
 */

/** How far before and after a bend its curve begins. */
const REACH = 45
/** The furthest a curve may pass from the corner it rounds, about 1.5 metres. */
const MAX_OFF = 4
/** How much of a turn one straight piece of a curve takes, in radians. */
const PIECE = 0.14

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1])
const towards = (a: MapPoint, b: MapPoint, d: number): MapPoint => {
  const share = d / (gap(a, b) || 1)
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]
}

export function smoothRoads(roads: Road[]): Road[] {
  /** Places where a road may be joined: every road's ends and corners. */
  const joints = roads.map(({ points }) => [points[0], points[points.length - 1]])
  const corners = roads.map(({ points }) => points)

  return roads.map((road, own) => {
    const { points } = road
    const others = (lists: MapPoint[][]) => lists.filter((_, i) => i !== own).flat()
    const ends = others(joints)
    const shared = others(corners)
    const smooth: MapPoint[] = [points[0]]
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
      const turn = Math.abs(
        Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])),
      )
      // Another road's end near by, or a corner it shares.
      const join = Math.min(...ends.map((p) => gap(p, b) - 4), ...shared.map((p) => (gap(p, b) < 2 ? 0 : Infinity)))
      // A curve that reaches this far passes `MAX_OFF` inside its corner.
      const within = (MAX_OFF * 2) / Math.max(Math.sin(turn / 2), 0.01)
      const reach = Math.min(REACH, within, gap(a, b) / 2, gap(b, c) / 2, join)
      const pieces = Math.ceil(turn / PIECE)
      if (reach < 3 || pieces < 2) {
        smooth.push(b)
        continue
      }
      const [from, to] = [towards(b, a, reach), towards(b, c, reach)]
      for (let k = 0; k <= pieces; k++) {
        const t = k / pieces
        const mix = (n: 0 | 1) => (1 - t) ** 2 * from[n] + 2 * t * (1 - t) * b[n] + t * t * to[n]
        smooth.push([mix(0), mix(1)])
      }
    }
    smooth.push(points[points.length - 1])
    // Two curves on a short piece meet in the middle of it.
    return { ...road, points: smooth.filter((p, i) => i === 0 || gap(p, smooth[i - 1]) > 0.5) }
  })
}
