import type { MapPoint } from '../data/types'
import { HANDHELD } from './frameRate'
import type { MarkerNodes } from './markerNodes'
import { JUNCTIONS, junctionsAlong, type Route } from './routes'
import { PHONE_WIDTH } from './space'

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
/** Length of the stem between the two, which is longer on a tag that stands out. The same as in BuildingMarker.css. */
const STEM = 10
const ACTIVE_STEM = 22
const stemOf = (node?: HTMLElement) => (node?.classList.contains('building-marker--active') ? ACTIVE_STEM : STEM)
/** Gap between an open label and the edge of the stage. */
const EDGE = 8

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** On whole pixels of the screen, or the letters of something that is moved as a picture would blur. */
const snap = (value: number) => {
  const sharp = window.devicePixelRatio || 1
  return Math.round(value * sharp) / sharp
}

/** Where a spot falls on the stage, in pixels, and whether it is in sight. */
export type ScreenSpot = { x: number; y: number; seen: boolean }

/** Room that something takes on the stage, in pixels. */
type Room = { west: number; north: number; east: number; south: number }

/** Moves the marker nodes over their spots on a stage of the given width. Returns the room that those in sight take. */
export function placeMarkers<A extends MarkerTraits>(nodes: MarkerNodes, anchors: A[], width: number, screenOf: (anchor: A) => ScreenSpot): Room[] {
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
  const taken: Room[] = []
  /** Half the height of a building's tag, which is smaller on a phone. */
  const tag = width > PHONE_WIDTH ? 15 : 13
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
    if (seen && !node.classList.contains('building-marker--hidden')) {
      const beside = half ?? (wide.has(id) ? small : tag)
      const south = raised ? y - stemOf(node) : y + tag
      taken.push({ west: x - beside, north: south - 2 * tag, east: x + beside, south })
    }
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
    node.style.transform = HANDHELD ? `translate(${snap(x)}px, ${snap(y)}px)` : `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
  }
  return taken
}

/** Gap between a building's spot or its tag and its name, in pixels. */
const NAME_GAP = 3
/** Room a name wants around it before it moves to another place, so that it does not jump to and fro. */
const NAME_ROOM = 2

type Name = { text: string | null; width: number; height: number; /** Which of its places it was in last, or -1. */ place: number }
/** What is known of the names on the page. Their size only has to be read once. */
const known = new WeakMap<HTMLElement, Name>()

/** Makes a name as wide as its lines really are. A box around broken lines is as wide as it may get otherwise. */
function measured(node: HTMLElement): Name {
  node.style.width = ''
  const lines = document.createRange()
  lines.selectNodeContents(node)
  node.style.width = `${Math.ceil(lines.getBoundingClientRect().width) + 1}px`
  return { text: node.textContent, width: node.offsetWidth, height: node.offsetHeight, place: -1 }
}

/** Where a name may go, best first: under its spot, beside the tag, under the spot but to one side, and over the tag. */
function placesFor({ x, y }: ScreenSpot, { width, height }: Name, tag: number, stem: number): [left: number, top: number][] {
  const middle = y - stem - tag
  const aside = width / 2 - tag
  return [
    [x - width / 2, y + NAME_GAP],
    [x + tag + NAME_GAP, middle - height / 2],
    [x - tag - NAME_GAP - width, middle - height / 2],
    [x - width / 2 + aside, y + NAME_GAP],
    [x - width / 2 - aside, y + NAME_GAP],
    [x - width / 2, middle - tag - NAME_GAP - height],
  ]
}

/**
 * Writes the names on the flat map, each by the tag of its building. They keep their size however far the map is, and one
 * that would run into a tag or an earlier name is left out until there is room.
 */
export function placeNames<A extends { id: string; /** Its building. */ of: string }>(
  nodes: MarkerNodes,
  names: A[],
  taken: Room[],
  stage: number,
  shown: boolean,
  screenOf: (name: A) => ScreenSpot,
) {
  if (!shown) {
    for (const { id } of names) nodes.get(id)?.style.setProperty('opacity', '0')
    return
  }
  const tag = stage > PHONE_WIDTH ? 15 : 13
  const rooms = [...taken]
  for (const name of names) {
    const node = nodes.get(name.id)
    if (!node) continue
    let own = known.get(node)
    if (!own || own.text !== node.textContent) known.set(node, (own = measured(node)))
    const spot = screenOf(name)
    const { width, height } = own
    const places = placesFor(spot, own, tag, stemOf(nodes.get(name.of)))
    const isFree = (place: number, room: number) => {
      const [left, top] = places[place]
      return !rooms.some((r) => left - room < r.east && left + width + room > r.west && top - room < r.south && top + height + room > r.north)
    }
    const isInside = (place: number) => places[place][0] >= 0 && places[place][0] + width <= stage
    let place = -1
    if (spot.seen) {
      const free = places.map((_, i) => i).filter((i) => isFree(i, NAME_ROOM))
      const best = free.find(isInside) ?? free[0] ?? -1
      // It only leaves the place it has for the best one. The edge of the stage may cut it off as the map slides.
      place = best !== 0 && own.place >= 0 && isFree(own.place, 0) ? own.place : best
    }
    node.style.opacity = place < 0 ? '0' : '1'
    // One that goes away fades where it was.
    const [left, top] = places[place < 0 ? Math.max(0, own.place) : place]
    own.place = place
    node.style.transform = `translate(${snap(left)}px, ${snap(top)}px)`
    if (place >= 0) rooms.push({ west: left, north: top, east: left + width, south: top + height })
  }
}
