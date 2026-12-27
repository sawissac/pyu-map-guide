import type { MapPoint } from './types'

/** One-way arrows: position and heading in degrees (0 = east, 90 = south). */
export const ROAD_ARROWS: { at: MapPoint; heading: number }[] = [
  { at: [664, 740], heading: 59 },
  { at: [419, 943], heading: 156 },
  { at: [541, 985], heading: 65 },
  { at: [582, 1213], heading: 172 },
  { at: [1677, 795], heading: 34 },
  { at: [1761, 778], heading: 95 },
  { at: [1777, 868], heading: 118 },
  { at: [1809, 868], heading: 165 },
  { at: [1677, 906], heading: -76 },
  { at: [951, 14], heading: -100 },
]

/** Hatched parking apron beside the east roundabout. */
export const PARKING_LOTS: MapPoint[][] = [
  [
    [1415, 722],
    [1448, 720],
    [1650, 782],
    [1642, 860],
    [1622, 922],
    [1606, 912],
    [1472, 872],
    [1531, 834],
    [1510, 780],
    [1414, 750],
  ],
]
