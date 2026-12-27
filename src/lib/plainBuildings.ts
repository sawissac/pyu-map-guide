import { BUILDINGS as TRACED } from '../data/buildings'
import { LANDMARKS } from '../data/campus'
import { ROADS } from '../data/roads'
import type { Building, MapPoint } from '../data/types'
import { EAVES } from './roofGeometry'
import { SCALE } from './space'
import { straighten } from './straighten'

const LANDMARK_OF = new Map(LANDMARKS.flatMap((landmark) => landmark.footprints.map((id) => [id, landmark] as const)))

/** Whether a building has a hipped tile roof, not a flat one. */
export function isTiled(building: Building) {
  const landmark = LANDMARK_OF.get(building.id)
  return landmark ? landmark.use !== 'store' : building.roof === 'hip'
}

/** Distance between the points below, in reference pixels. */
const APART = 8

/** Points along the middle and both edges of every road. */
const ON_ROADS = ROADS.flatMap(({ points, width }) =>
  points.slice(1).flatMap((b, i) => {
    const a = points[i]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const side: MapPoint = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
    const steps = Math.ceil(length / APART)
    return Array.from({ length: steps + 1 }, (_, k) => k / steps).flatMap((t) =>
      [-1, 0, 1].map((edge): MapPoint => {
        const out = edge * (width / 2 + EAVES / SCALE)
        return [a[0] + (b[0] - a[0]) * t + side[0] * out, a[1] + (b[1] - a[1]) * t + side[1] * out]
      }),
    )
  }),
)

/** Points along the walls of every building. */
const ON_WALLS = TRACED.flatMap(({ id, points }) =>
  points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length]
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / APART)
    return Array.from({ length: steps }, (_, k) => ({ id, at: [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps] as MapPoint }))
  }),
)

/** What a building may not grow over. */
const around = (building: Building) => [...ON_ROADS, ...ON_WALLS.filter(({ id }) => id !== building.id).map(({ at }) => at)]

/** The buildings as they are modelled: those with a tile roof get a plain outline, so the roof is one calm shape. */
export const BUILDINGS: Building[] = TRACED.map((building) =>
  isTiled(building) ? { ...building, points: straighten(building.points, around(building)) } : building,
)
