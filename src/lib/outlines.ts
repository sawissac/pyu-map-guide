import { PLOTS } from '../data/campus'
import type { MapPoint, Plot } from '../data/types'

/*
 * Outlines drawn by hand in buildings.ts, in place of a traced one. All in reference pixels.
 */

/**
 * Outline with right angles only. `centre` is the point the walls are measured from, and `turn` the direction of the
 * walls, in degrees clockwise from east. `walls` takes turns: how far along that direction, then how far across it.
 * The first two numbers are a corner. Each one after moves on to the next corner, and the last wall leads back.
 * Four numbers make a rectangle, as two opposite corners. Six make an L.
 */
export function square(centre: MapPoint, turn: number, walls: number[]): MapPoint[] {
  const corners: MapPoint[] = []
  for (let i = 0; i < walls.length; i += 2) {
    corners.push([walls[i], walls[(i + walls.length - 1) % walls.length]], [walls[i], walls[i + 1]])
  }
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  return corners.map(([along, across]) => [centre[0] + along * cos - across * sin, centre[1] + along * sin + across * cos])
}

/** A direction in line with the walls of a building, on the map. */
export function alongPlot({ turn }: Plot, [x, y]: MapPoint): MapPoint {
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  return [x * cos - y * sin, x * sin + y * cos]
}

/** A point measured from the centre of a building in line with its walls, on the map. */
export function onPlot(plot: Plot, at: MapPoint): MapPoint {
  const [x, y] = alongPlot(plot, at)
  return [plot.centre[0] + x, plot.centre[1] + y]
}

/** Whether a point on the map is before a building where nothing may grow, or within some reference pixels of that. */
export function keptClear([x, y]: MapPoint, within = 0): boolean {
  return PLOTS.some((plot) => {
    const [dx, dy] = [x - plot.centre[0], y - plot.centre[1]]
    const [ax, ay] = alongPlot(plot, [1, 0])
    const [along, across] = [dx * ax + dy * ay, dy * ax - dx * ay]
    return plot.clear?.some(([x0, y0, x1, y1]) => along > x0 - within && along < x1 + within && across > y0 - within && across < y1 + within)
  })
}

/** One arm of the chapel, for a reach of 1: a nook, one side of the gable, its tip, and the other side. */
const ARM: MapPoint[] = [[0.508, -0.508], [0.74, -0.517], [1, 0], [0.74, 0.517]]

/** Outline of four gabled arms around a middle. `turn` is the direction of the first one, in degrees clockwise from east. */
export function fourArms(centre: MapPoint, reach: number, turn: number): MapPoint[] {
  return [0, 1, 2, 3].flatMap((arm) => {
    const angle = ((turn + arm * 90) * Math.PI) / 180
    const [cos, sin] = [Math.cos(angle) * reach, Math.sin(angle) * reach]
    return ARM.map(([x, y]): MapPoint => [centre[0] + x * cos - y * sin, centre[1] + x * sin + y * cos])
  })
}
