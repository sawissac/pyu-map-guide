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
