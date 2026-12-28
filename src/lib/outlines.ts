import type { MapPoint } from '../data/types'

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

/** Outline with sides of equal length. `turn` is the direction of the first corner, in degrees clockwise from east. */
export function evenSided(sides: number, centre: MapPoint, radius: number, turn: number): MapPoint[] {
  return Array.from({ length: sides }, (_, i) => {
    const angle = (turn * Math.PI) / 180 + (i / sides) * Math.PI * 2
    return [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius]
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
