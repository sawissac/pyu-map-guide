import { BUILDINGS } from '../data/buildings'
import { CAR_PARKS, LANDMARKS, PONDS } from '../data/campus'
import { ROADS, WATERWAYS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { smoothLoop } from './space'

/*
 * The middle of the campus as a few flat shapes, for the loading screen. It is drawn from the same data as the model, but
 * needs none of its code, which is still on its way by then.
 */

/** The part that is drawn, in reference pixels: the teaching buildings around the ponds, four wide to three high. */
export const SKETCH = { x: 360, y: 185, width: 1440, height: 1080 }

const outline = (points: MapPoint[], closed = true) => `M${points.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join('L')}${closed ? 'z' : ''}`

/** One path for all that look the same, as every fold of the sheet draws the whole of it. */
function gather<T>(items: readonly T[], look: (item: T) => string, draw: (item: T) => string): [look: string, d: string][] {
  const paths = new Map<string, string>()
  for (const item of items) paths.set(look(item), (paths.get(look(item)) ?? '') + draw(item))
  return [...paths]
}

const inSight = (points: MapPoint[]) =>
  points.some(([x, y]) => x > SKETCH.x - 40 && x < SKETCH.x + SKETCH.width + 40 && y > SKETCH.y - 40 && y < SKETCH.y + SKETCH.height + 40)

const ROOFS = new Map(LANDMARKS.flatMap(({ footprints, roofColor }) => footprints.map((id) => [id, roofColor] as const)))

export const SKETCH_PONDS = PONDS.map(({ points }) => outline(smoothLoop(points))).join('')
export const SKETCH_PAVED = CAR_PARKS.map(({ points }) => outline(points)).join('')
/** By width, in reference pixels. */
export const SKETCH_STREAMS = gather(WATERWAYS, ({ width }) => String(width), ({ points }) => outline(points, false))
export const SKETCH_PATHS = gather(ROADS.filter((road) => road.kind === 'path' && inSight(road.points)), ({ width }) => String(width), ({ points }) => outline(points, false))
export const SKETCH_ROADS = gather(ROADS.filter((road) => road.kind !== 'path' && inSight(road.points)), ({ width }) => String(width), ({ points }) => outline(points, false))
/** By the colour of the roof. Empty for the buildings nobody looks for. */
export const SKETCH_ROOFS = gather(BUILDINGS.filter(({ points }) => inSight(points)), ({ id }) => ROOFS.get(id) ?? '', ({ points }) => outline(points))
