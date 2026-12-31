import { BUILDINGS } from '../data/buildings'
import { CAR_PARKS, LANDMARKS, PONDS } from '../data/campus'
import { ROADS, WATERWAYS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { mulberry32, pointInPolygon, smoothLoop } from './space'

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

/** All roofs in one, for the walls below them. */
export const SKETCH_WALLS = SKETCH_ROOFS.map(([, d]) => d).join('')

type Puff = { x: number; y: number; r: number }

const circle = ({ x, y, r }: Puff) => `M${Math.round(x - r)} ${Math.round(y)}a${Math.round(r)} ${Math.round(r)} 0 1 0 ${Math.round(r) * 2} 0a${Math.round(r)} ${Math.round(r)} 0 1 0 ${-Math.round(r) * 2} 0z`

function gapToLine([ax, ay]: MapPoint, [bx, by]: MapPoint, x: number, y: number) {
  const [dx, dy] = [bx - ax, by - ay]
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(ax + dx * t - x, ay + dy * t - y)
}

/** Clumps of trees on the open grass. The model has its own; these only need to look at home here. */
function plantSketch() {
  const random = mulberry32(77)
  const areas = [...PONDS.map(({ points }) => smoothLoop(points)), ...CAR_PARKS.map(({ points }) => points), ...BUILDINGS.map(({ points }) => points)].filter(inSight)
  const lines = [...ROADS, ...WATERWAYS].filter(({ points }) => inSight(points))
  const free = (x: number, y: number, r: number) =>
    !areas.some((area) => pointInPolygon(x, y, area) || area.some((p, i) => gapToLine(p, area[(i + 1) % area.length], x, y) < r)) &&
    !lines.some(({ points, width }) => points.some((p, i) => i > 0 && gapToLine(points[i - 1], p, x, y) < r + width / 2))

  const green: Puff[] = []
  const pink: Puff[] = []
  const middles: Puff[] = []
  for (let i = 0; i < 900 && middles.length < 90; i++) {
    const r = 17 + random() * 9
    const middle = { x: SKETCH.x + random() * SKETCH.width, y: SKETCH.y + random() * SKETCH.height, r }
    const { x, y } = middle
    if (!free(x, y, r * 1.8) || middles.some((other) => Math.hypot(other.x - x, other.y - y) < 62)) continue
    middles.push(middle)
    const crown = middles.length % 5 === 0 ? pink : green
    crown.push({ x, y: y - r * 0.35, r }, { x: x - r * 0.85, y: y + r * 0.3, r: r * 0.72 }, { x: x + r * 0.85, y: y + r * 0.3, r: r * 0.72 })
  }
  const draw = (puffs: Puff[]) => puffs.map(circle).join('')
  /** Where the sun falls on a crown: a smaller round towards the upper left. */
  const lit = (puffs: Puff[]) => draw(puffs.map(({ x, y, r }) => ({ x: x - r * 0.2, y: y - r * 0.24, r: r * 0.62 })))
  return {
    shadows: draw(middles.map(({ x, y, r }) => ({ x: x + r * 0.5, y: y + r * 0.75, r: r * 1.5 }))),
    crowns: [
      { kind: 'leaf', whole: draw(green), lit: lit(green) },
      { kind: 'blossom', whole: draw(pink), lit: lit(pink) },
    ] as const,
  }
}

export const SKETCH_TREES = plantSketch()

/** Short waves on the ponds, well away from the shore. */
export const SKETCH_WAVES = PONDS.map(({ points }) => smoothLoop(points))
  .flatMap((shore) => {
    const waves: string[] = []
    for (let y = SKETCH.y + 30, row = 0; y < SKETCH.y + SKETCH.height; y += 52, row++) {
      for (let x = SKETCH.x + 20 + (row % 2) * 58; x < SKETCH.x + SKETCH.width; x += 116) {
        const inside = [-14, 58].every((dx) => [-18, 18].every((dy) => pointInPolygon(x + dx, y + dy, shore)))
        if (inside) waves.push(`M${x} ${y}q11 -11 22 0t22 0`)
      }
    }
    return waves
  })
  .join('')
