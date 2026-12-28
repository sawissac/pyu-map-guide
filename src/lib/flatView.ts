import type { MapPoint } from '../data/types'
import { MAP_H, MAP_W, MAP_X, MAP_Y } from './space'

/* What the flat map shows, and how that follows a drag, a pinch or a fit. */

/** The map point in the middle of the screen, and CSS pixels per reference pixel. */
export type FlatView = { x: number; y: number; zoom: number }
export type Size = { width: number; height: number }
/** Part of the screen, in CSS pixels from its top left corner. */
export type Box = { left: number; top: number; right: number; bottom: number }

const MAX_ZOOM = 5
/** Closest a fit goes, so that a short walk keeps its surroundings. */
const FIT_ZOOM = 2.2
/** Room around what is fitted, in reference pixels. */
const MARGIN = 40
/** How far past the edge of the map its middle may go, as a share of the screen, to clear a panel. */
const PAST_EDGE = 0.35

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Keeps the zoom and the middle within reason, so the map cannot be lost off the screen. */
export function keptOnMap({ x, y, zoom }: FlatView, { width, height }: Size): FlatView {
  const next = clamp(zoom, Math.min(width / MAP_W, height / MAP_H) * 0.9, MAX_ZOOM)
  const [over, under] = [(width / next) * PAST_EDGE, (height / next) * PAST_EDGE]
  return { x: clamp(x, MAP_X - over, MAP_X + MAP_W + over), y: clamp(y, MAP_Y - under, MAP_Y + MAP_H + under), zoom: next }
}

/** The view that shows all the points within `room`. */
export function fitted(points: MapPoint[], size: Size, room: Box): FlatView {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const [west, east, north, south] = [Math.min(...xs) - MARGIN, Math.max(...xs) + MARGIN, Math.min(...ys) - MARGIN, Math.max(...ys) + MARGIN]
  const zoom = Math.min(FIT_ZOOM, Math.max(1, room.right - room.left) / (east - west), Math.max(1, room.bottom - room.top) / (south - north))
  return keptOnMap(
    {
      x: (west + east) / 2 - ((room.left + room.right - size.width) / 2) / zoom,
      y: (north + south) / 2 - ((room.top + room.bottom - size.height) / 2) / zoom,
      zoom,
    },
    size,
  )
}

export function onScreen(view: FlatView, size: Size, [x, y]: MapPoint): [x: number, y: number] {
  return [size.width / 2 + (x - view.x) * view.zoom, size.height / 2 + (y - view.y) * view.zoom]
}

export function onMap(view: FlatView, size: Size, x: number, y: number): MapPoint {
  return [view.x + (x - size.width / 2) / view.zoom, view.y + (y - size.height / 2) / view.zoom]
}

/** Zooms by `factor`, holding still the point of the map at the given spot of the screen. */
export function zoomedAbout(view: FlatView, size: Size, x: number, y: number, factor: number): FlatView {
  const held = onMap(view, size, x, y)
  const { zoom } = keptOnMap({ ...view, zoom: view.zoom * factor }, size)
  return keptOnMap({ x: held[0] - (x - size.width / 2) / zoom, y: held[1] - (y - size.height / 2) / zoom, zoom }, size)
}

/** Slides the map along with a drag of so many screen pixels. */
export function slid(view: FlatView, size: Size, dx: number, dy: number): FlatView {
  return keptOnMap({ ...view, x: view.x - dx / view.zoom, y: view.y - dy / view.zoom }, size)
}
