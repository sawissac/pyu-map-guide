import * as THREE from 'three'
import { CAR_PARKS, COURTS, PONDS, TRACK, type Landmark } from '../data/campus'
import { ROADS, WATERWAYS } from '../data/roads'
import type { MapPoint, Road } from '../data/types'
import { frameCount } from './frameCount'
import { PORTABLE } from './frameRate'
import { BUILDINGS } from './plainBuildings'
import { MAP_W, MAP_H, MAP_X, MAP_Y, mapOutline, smoothLoop } from './space'
import type { Theme } from './theme'

/**
 * Pixels across the drawing. A fine one takes about 100 MB, so a tablet or phone gets a rough one with a seventh of that,
 * which is about as sharp as its screen while the map is far away. Squares (`mapSquares.ts`) do the rest.
 */
const WIDTH = PORTABLE ? 1536 : 4096
/** How sharp the whole drawing is, in its pixels per reference pixel. */
export const SHEET_DENSITY = WIDTH / MAP_W

/** A part of the map, in reference pixels from its top left corner. */
export type Patch = { x: number; y: number; width: number; height: number }

const PALETTES = {
  light: {
    land: '#f4f3f0',
    green: '#c6ecc0',
    water: '#a3d5ff',
    road: '#ffffff',
    roadEdge: '#cdd2d8',
    path: '#b9bec4',
    highway: '#fde293',
    highwayEdge: '#f2bd42',
    building: '#e4e1da',
    buildingEdge: '#c9c5bc',
    paved: '#e6e8eb',
    track: '#f0c9a8',
    label: '#4a4f55',
    halo: '#ffffff',
  },
  dark: {
    land: '#242f3e',
    green: '#24443c',
    water: '#132238',
    road: '#48546a',
    roadEdge: '#1b2431',
    path: '#657086',
    highway: '#8a7a55',
    highwayEdge: '#3f3724',
    building: '#313d50',
    buildingEdge: '#45536b',
    paved: '#2d3849',
    track: '#6b4c3e',
    label: '#d5dbe4',
    halo: '#1b2431',
  },
} satisfies Record<Theme, Record<string, string>>

/** The colour of the land, which goes on around the map where it shows by itself. */
export const landColor = (theme: Theme) => PALETTES[theme].land

const STREETS = ROADS.filter((road) => road.kind !== 'path')
  // The highway lies over the roads that meet it.
  .sort((a, b) => Number(a.kind === 'highway') - Number(b.kind === 'highway'))
const PATHS = ROADS.filter((road) => road.kind === 'path')

function trace(ctx: CanvasRenderingContext2D, points: MapPoint[]) {
  ctx.beginPath()
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
}

/** Height of a name's letters, and how wide a line of them may grow, in reference pixels. */
const LETTERS = 19
const LINE_WIDTH = 190
/** How far below the middle of its building a name starts, which leaves the marker above it clear. */
const BELOW = 12

/** Breaks a name into lines that are not too wide. */
function wrapped(ctx: CanvasRenderingContext2D, name: string) {
  return name.split(' ').reduce<string[]>((lines, word) => {
    const joined = `${lines.at(-1) ?? ''} ${word}`.trim()
    if (lines.length === 0 || ctx.measureText(joined).width > LINE_WIDTH) lines.push(word)
    else lines[lines.length - 1] = joined
    return lines
  }, [])
}

/** The names of the buildings with a code. One that would run into another is left out. */
function writeNames(ctx: CanvasRenderingContext2D, landmarks: Landmark[], ink: string, halo: string) {
  ctx.font = `600 ${LETTERS}px 'Anuphan Variable', system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.setLineDash([])
  ctx.lineWidth = 5
  ctx.strokeStyle = halo
  ctx.fillStyle = ink
  const taken: [west: number, north: number, east: number, south: number][] = []
  for (const { name, codes, footprints, at, plot } of landmarks) {
    const points = at ? [plot?.centre ?? at] : BUILDINGS.filter((b) => footprints.includes(b.id)).flatMap((b) => b.points)
    if (!codes?.length || points.length === 0) continue
    const xs = points.map((p) => p[0])
    const ys = points.map((p) => p[1])
    const x = (Math.min(...xs) + Math.max(...xs)) / 2
    const y = (Math.min(...ys) + Math.max(...ys)) / 2 + BELOW
    const lines = wrapped(ctx, name)
    const half = Math.max(...lines.map((line) => ctx.measureText(line).width)) / 2
    const box = [x - half, y, x + half, y + lines.length * LETTERS * 1.15] as const
    if (taken.some(([w, n, e, s]) => box[0] < e && box[2] > w && box[1] < s && box[3] > n)) continue
    taken.push([...box])
    lines.forEach((line, i) => {
      ctx.strokeText(line, x, y + i * LETTERS * 1.15)
      ctx.fillText(line, x, y + i * LETTERS * 1.15)
    })
  }
}

/** What the polygons are drawn with, in both themes: a shade over the map, then outlines, and the middles of roads and streams. */
const DIAGRAM = { shade: 'rgb(9 15 22 / 0.74)', outline: '#aef3ff', middle: '#ffc46b' }

/**
 * Draws the shapes that the map is made of over it: every outline, the line down the middle of all that has a width, and
 * a dot on each point as it is in `src/data`. Counts them too. `thin` is the size of a pixel, in reference pixels.
 */
function drawPolygons(ctx: CanvasRenderingContext2D, landmarks: Landmark[], thin: number) {
  ctx.fillStyle = DIAGRAM.shade
  ctx.fillRect(MAP_X, MAP_Y, MAP_W, MAP_H)
  ctx.setLineDash([])
  let shapes = 0
  let points = 0
  /** `line` is what is drawn through the points, where that has more of a curve than they have. */
  const show = (corners: MapPoint[], colour: string, line = corners) => {
    trace(ctx, line)
    if (colour === DIAGRAM.outline) ctx.closePath()
    ctx.lineWidth = 2.2 * thin
    ctx.strokeStyle = colour
    ctx.stroke()
    ctx.beginPath()
    for (const [x, y] of corners) {
      ctx.moveTo(x, y)
      ctx.arc(x, y, 3.5 * thin, 0, Math.PI * 2)
    }
    ctx.fillStyle = colour
    ctx.fill()
    shapes += 1
    points += corners.length
  }

  for (const { points: middle } of [...WATERWAYS, ...PATHS, ...STREETS]) show(middle, DIAGRAM.middle)
  for (const lot of CAR_PARKS) show(lot.points, DIAGRAM.outline)
  for (const { corner: [x, y], size: [w, h] } of COURTS) show([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], DIAGRAM.outline)
  for (const pond of PONDS) show(pond.points, DIAGRAM.outline, smoothLoop(pond.points))
  for (const walls of buildingOutlines(landmarks)) show(walls, DIAGRAM.outline)
  frameCount.shapes = shapes
  frameCount.points = points
}

/** The walls of everything that is drawn as a building. */
const buildingOutlines = (landmarks: Landmark[]) => [...BUILDINGS.map((b) => b.points), ...landmarks.flatMap((l) => (l.plot ? [l.plot.walls] : []))]

/** What the map shows. */
export type Drawn = {
  theme: Theme
  landmarks: Landmark[]
  /** Whether the names are part of the drawing. The page writes them over it otherwise, always at a size that can be read. */
  named: boolean
  /** Whether the shapes it is made of show over it, with their points. */
  polygons: boolean
}

/** Draws the campus flat, in the manner of a street map on a phone. All sizes are in reference pixels, of which a pixel is `thin`. */
function draw(ctx: CanvasRenderingContext2D, { theme, landmarks, named, polygons }: Drawn, thin: number) {
  const colour = PALETTES[theme]
  ctx.lineCap = ctx.lineJoin = 'round'

  const fill = (points: MapPoint[], paint: string) => {
    trace(ctx, points)
    ctx.closePath()
    ctx.fillStyle = paint
    ctx.fill()
  }
  const line = (points: MapPoint[], paint: string, width: number) => {
    trace(ctx, points)
    ctx.strokeStyle = paint
    ctx.lineWidth = width
    ctx.stroke()
  }

  // Nothing is drawn past the rounded corners of the board.
  trace(ctx, mapOutline())
  ctx.closePath()
  ctx.clip()
  fill(mapOutline(), colour.land)
  for (const lot of CAR_PARKS) fill(lot.points, colour.paved)

  const { centre, halfWidth, halfStraight, laneBand } = TRACK
  const oval = (inset: number, paint: string) => {
    ctx.beginPath()
    ctx.roundRect(
      centre[0] - halfWidth + inset,
      centre[1] - halfStraight - halfWidth + inset,
      (halfWidth - inset) * 2,
      (halfStraight + halfWidth - inset) * 2,
      halfWidth - inset,
    )
    ctx.fillStyle = paint
    ctx.fill()
  }
  oval(0, colour.track)
  oval(laneBand, colour.green)

  ctx.fillStyle = colour.track
  for (const { corner, size } of COURTS) ctx.fillRect(...corner, ...size)
  for (const water of WATERWAYS) line(water.points, colour.water, water.width)
  for (const pond of PONDS) fill(smoothLoop(pond.points), colour.water)

  const isHighway = (road: Road) => road.kind === 'highway'
  // All the edges first, so that roads run into each other where they meet.
  for (const road of STREETS) line(road.points, isHighway(road) ? colour.highwayEdge : colour.roadEdge, road.width + 4)
  for (const road of STREETS) line(road.points, isHighway(road) ? colour.highway : colour.road, road.width)
  ctx.setLineDash([8, 8])
  for (const road of PATHS) line(road.points, colour.path, road.width)
  ctx.setLineDash([])
  ctx.lineWidth = 1.5
  ctx.strokeStyle = colour.buildingEdge
  for (const points of buildingOutlines(landmarks)) {
    fill(points, colour.building)
    ctx.stroke()
  }
  if (polygons) drawPolygons(ctx, landmarks, thin)
  if (named) writeNames(ctx, landmarks, colour.label, colour.halo)
}

/** Draws a part of the map on a canvas, as large as that is. */
export function paintMap(canvas: HTMLCanvasElement, { x, y, width, height }: Patch, drawn: Drawn) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  ctx.scale(canvas.width / width, canvas.height / height)
  ctx.translate(-x, -y)
  draw(ctx, drawn, width / canvas.width)
}

/** The whole map on one sheet. */
export function createPaperMap(drawn: Drawn): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.round((WIDTH * MAP_H) / MAP_W)
  paintMap(canvas, { x: MAP_X, y: MAP_Y, width: MAP_W, height: MAP_H }, drawn)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/**
 * Gives back the memory of a drawing that has been replaced. Its canvas holds as much as its texture does, and some
 * phones only let go of one long after it is out of use, unless it is made empty.
 */
export function discard(texture: THREE.CanvasTexture) {
  texture.dispose()
  texture.image.width = texture.image.height = 0
}
