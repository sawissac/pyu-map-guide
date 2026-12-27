import { BUILDINGS as TRACED } from '../data/buildings'
import { LANDMARKS } from '../data/campus'
import { ROADS } from '../data/roads'
import type { Building, MapPoint } from '../data/types'
import { fitRoofs, simplify } from './eaves'
import { EAVES } from './roofGeometry'
import { SCALE, clipToMap } from './space'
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

/** How far a flat roof stands out from its walls. */
const FLAT_EAVES = 0.2

/** A building as it is modelled. */
export type PlainBuilding = Building & {
  /** Outline of the roof, eaves included. No roof reaches into another. */
  roofPoints: MapPoint[]
}

function anticlockwise(points: MapPoint[]) {
  const area = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length]
    return sum + x * nextY - y * nextX
  }, 0)
  return area < 0 ? [...points].reverse() : points
}

/** Outline of a building's walls. Traced ones with a tile roof get a plain one, so the roof is one calm shape. */
function outlineOf(building: Building) {
  const plain = isTiled(building) && !building.drawn
  const outline = plain ? straighten(building.points, around(building)) : building.points
  const onMap = clipToMap(outline)
  const kept = anticlockwise(onMap.length < 3 ? outline : onMap)
  return plain ? simplify(kept) : kept
}

const FITTED = fitRoofs(
  TRACED.map((building) => ({ points: outlineOf(building), eaves: (isTiled(building) ? EAVES : FLAT_EAVES) / SCALE })),
)

/** The buildings as they are modelled, with plain outlines and roofs that keep clear of each other. */
export const BUILDINGS: PlainBuilding[] = TRACED.map((building, i) => ({
  ...building,
  points: FITTED[i].walls,
  roofPoints: FITTED[i].roof,
}))
