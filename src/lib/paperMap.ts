import * as THREE from 'three'
import { CAR_PARKS, COURTS, PONDS, TRACK, type Landmark } from '../data/campus'
import { ROADS, WATERWAYS } from '../data/roads'
import type { MapPoint, Road } from '../data/types'
import { BUILDINGS } from './plainBuildings'
import { MAP_W, MAP_H, MAP_X, MAP_Y, mapOutline, smoothLoop } from './space'
import type { Theme } from './theme'

/** Pixels across the drawing. Every handheld can hold a picture this wide. */
const WIDTH = 4096
/** How sharp the whole drawing is, in its pixels per reference pixel. */
export const SHEET_DENSITY = WIDTH / MAP_W
/** Most pixels a part of it may take. */
const PATCH_PIXELS = 5_000_000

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

/** What the map shows. */
export type Drawn = {
  theme: Theme
  landmarks: Landmark[]
  /** Whether the names are part of the drawing. The page writes them over it otherwise, always at a size that can be read. */
  named: boolean
}

/** Draws the campus flat, in the manner of a street map on a phone. All sizes are in reference pixels. */
function draw(ctx: CanvasRenderingContext2D, { theme, landmarks, named }: Drawn) {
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
  for (const points of [...BUILDINGS.map((b) => b.points), ...landmarks.flatMap((l) => (l.plot ? [l.plot.walls] : []))]) {
    fill(points, colour.building)
    ctx.stroke()
  }
  if (named) writeNames(ctx, landmarks, colour.label, colour.halo)
}

/** A sheet with a part of the map on it. */
function sheetOf({ x, y, width, height }: Patch, density: number, drawn: Drawn): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * density)
  canvas.height = Math.round(height * density)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  ctx.scale(canvas.width / width, canvas.height / height)
  ctx.translate(-x, -y)
  draw(ctx, drawn)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** The whole map. */
export function createPaperMap(drawn: Drawn): THREE.CanvasTexture {
  const texture = sheetOf({ x: MAP_X, y: MAP_Y, width: MAP_W, height: MAP_H }, SHEET_DENSITY, drawn)
  texture.anisotropy = 8
  return texture
}

/** A part of the map, as sharp as the screen shows it, for when it is nearer than the whole drawing is made for. */
export function createPatch(drawn: Drawn, patch: Patch, density: number): THREE.CanvasTexture {
  const texture = sheetOf(patch, Math.min(density, Math.sqrt(PATCH_PIXELS / (patch.width * patch.height))), drawn)
  // Shown at its own size, so it needs no smaller copies of itself.
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  return texture
}
