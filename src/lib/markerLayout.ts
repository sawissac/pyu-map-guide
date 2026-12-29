import type { MapPoint } from '../data/types'
import type { MarkerNodes } from './markerNodes'
import { JUNCTIONS, junctionsAlong, type Route } from './routes'

/*
 * Which HTML markers the map shows, and how they keep clear of each other. The 3D model and the flat map both use this,
 * and differ only in where a spot falls on the screen.
 */

/** What an HTML marker is tied to, wherever on the screen that is. */
export type MarkerTraits = {
  id: string
  /** Hangs above its spot, as a building's tag does, rather than lying on it. */
  raised?: boolean
  /** What it does when it would lie on an earlier marker: go away, or shrink to a dot. Others always stay. */
  crowded?: 'hide' | 'dot'
}

type Shown = {
  /** Landmarks with a marker on screen. */
  markedIds: string[]
  /** Junctions with a marker on screen. */
  pointIds: string[]
  route: Route | null
  /** Whether the junctions along the route show their names. */
  showStops: boolean
}

/** Every marker with its spot, those that matter most first. `roofOf` and `spotOf` say where the spots are. */
export function markerAnchors<T>(
  { markedIds, pointIds, route, showStops }: Shown,
  roofOf: (id: string) => T | undefined,
  spotOf: (at: MapPoint) => T,
): (MarkerTraits & { at: T })[] {
  const roofs = markedIds.flatMap((id) => {
    const roof = roofOf(id)
    return roof === undefined ? [] : [{ id, at: roof, raised: true }]
  })
  // Along a route, its two ends come first and its stops next. Other buildings only show where that leaves room.
  const following = showStops && route
  const isMain = ({ id }: { id: string }) => !following || id === route.from || id === route.to
  return [
    ...roofs.filter(isMain),
    // Where stops crowd together, the ones with a turn matter most.
    ...(following ? junctionsAlong(route) : [])
      .sort((a, b) => Number(a.turn === 'straight') - Number(b.turn === 'straight'))
      .map(({ id, at }) => ({ id: `stop-${id}`, at: spotOf(at), crowded: 'hide' as const })),
    ...roofs.filter((roof) => !isMain(roof)).map((roof) => ({ ...roof, crowded: 'hide' as const })),
    ...JUNCTIONS.filter((j) => pointIds.includes(j.id)).map(({ id, at }) => ({ id, at: spotOf(at), crowded: 'dot' as const })),
  ]
}

/** Half the width of a small marker, and the height one needs to itself, in pixels. */
const HALF = 17
const CLEAR_Y = 21
/** Height of a building's tag above the spot it marks. */
const TAG_RISE = 25
/** Gap between an open label and the edge of the stage. */
const EDGE = 8

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Where a spot falls on the stage, in pixels, and whether it is in sight. */
export type ScreenSpot = { x: number; y: number; seen: boolean }

/** Moves the marker nodes over their spots on a stage of the given width. */
export function placeMarkers<A extends MarkerTraits>(nodes: MarkerNodes, anchors: A[], width: number, screenOf: (anchor: A) => ScreenSpot) {
  // All reading of the layout comes first, so the browser only has to work it out once.
  const halves = new Map<string, number>()
  /** Those of markers that are wider than most without their label, for showing several codes. */
  const wide = new Map<string, number>()
  for (const { id } of anchors) {
    const node = nodes.get(id)
    const tag = node?.firstElementChild
    if (tag instanceof HTMLElement && node?.classList.contains('building-marker--open')) halves.set(id, tag.offsetWidth / 2)
    const face = tag?.firstElementChild
    if (face instanceof HTMLElement && node?.classList.contains('building-marker--grouped')) wide.set(id, face.offsetWidth / 2 + 2)
  }
  const placed: { x: number; y: number; half: number }[] = []
  for (const anchor of anchors) {
    const { id, raised, crowded } = anchor
    const node = nodes.get(id)
    if (!node) continue
    const spot = screenOf(anchor)
    const { x, y } = spot
    let { seen } = spot
    const middle = raised ? y - TAG_RISE : y
    const small = wide.get(id) ?? HALF
    if (seen && !crowded) placed.push({ x, y: middle, half: halves.get(id) ?? small })
    if (seen && crowded) {
      const covered = placed.some((p) => Math.abs(p.x - x) < p.half + small && Math.abs(p.y - middle) < CLEAR_Y)
      if (!covered) placed.push({ x, y: middle, half: small })
      if (crowded === 'hide') seen = !covered
      else node.classList.toggle('point-marker--crowded', covered)
    }
    node.style.visibility = seen ? 'visible' : 'hidden'
    const half = halves.get(id)
    if (half !== undefined) {
      // The label slides along its stem to stay on the stage.
      const room = Math.max(0, width - 2 * EDGE - 2 * half)
      const left = clamp(x - half, EDGE, EDGE + room)
      const shift = clamp(left - (x - half), 12 - half, half - 12)
      node.style.setProperty('--label-shift', `${shift.toFixed(1)}px`)
    } else {
      // Without its label, a marker belongs right over its stem.
      node.style.removeProperty('--label-shift')
    }
    node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
  }
}
