import * as THREE from 'three'
import { CAR_PARKS, COURTS, TRACK, type CarPark, type Court } from '../data/campus'
import { LANES_3D } from '../data/lanes'
import { ROADS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { sampleGround } from './groundField'
import { mulberry32, pointInPolygon } from './space'

/** Canvas pixels per reference-map pixel. */
const DETAIL = 4

const BAY_WIDTH = 9
const BAY_DEPTH = 15
/** One spine to the next: two bays back to back, plus the aisle between. */
const ROW_PITCH = 47

export type Painting = {
  id: string
  x: number
  y: number
  w: number
  h: number
  /** Height it lies at, in world units. */
  lift: number
  draw: (ctx: CanvasRenderingContext2D) => void
}

/** Thickness of the slabs the track and courts are laid on, in world units. */
export const TRACK_LIFT = 0.16
export const COURT_LIFT = 0.1

type Bay = {
  /** Middle of the bay. */
  at: MapPoint
  /** Middle of its closed end, on the spine line. */
  head: MapPoint
  /** Unit vector along the row. */
  along: MapPoint
}

function baysOf(lot: CarPark): Bay[] {
  const a = THREE.MathUtils.degToRad(lot.rowAngle)
  const along: MapPoint = [Math.cos(a), Math.sin(a)]
  const across: MapPoint = [-along[1], along[0]]
  const cx = lot.points.reduce((sum, p) => sum + p[0], 0) / lot.points.length
  const cy = lot.points.reduce((sum, p) => sum + p[1], 0) / lot.points.length
  const at = (u: number, v: number): MapPoint => [cx + along[0] * u + across[0] * v, cy + along[1] * u + across[1] * v]

  const bays: Bay[] = []
  for (const v of lot.rows ?? Array.from({ length: 9 }, (_, row) => (row - 4) * ROW_PITCH)) {
    for (let i = -24; i <= 24; i++) {
      for (const side of lot.oneSided ? [lot.oneSided] : [-1, 1]) {
        const u = i * BAY_WIDTH
        const middle = at(u, v + (side * BAY_DEPTH) / 2)
        const fits = [-1, 1].every((e) => pointInPolygon(...at(u + e * 8, v + side * (BAY_DEPTH + 5)), lot.points) && pointInPolygon(...at(u + e * 8, v), lot.points))
        const { road, building, water } = sampleGround(...middle)
        if (fits && road > 0.9 && building > 1 && water > 0.8) bays.push({ at: middle, head: at(u, v), along })
      }
    }
  }
  return bays
}

const BAYS = CAR_PARKS.map((lot) => ({ lot, bays: baysOf(lot) }))

export type ParkedCar = { at: MapPoint; /** Degrees clockwise from east. */ heading: number; paint: number }

/** Fills a good share of the bays, nose in or nose out. */
export function parkedCars(): ParkedCar[] {
  const random = mulberry32(911)
  const parked = BAYS.flatMap(({ lot, bays }) =>
    bays.flatMap(({ at }) => {
      const taken = random() < 0.58
      const heading = lot.rowAngle + (random() < 0.8 ? 90 : -90) + (random() - 0.5) * 5
      const paint = random()
      return taken ? [{ at, heading, paint }] : []
    }),
  )
  return [...parked, ...CAR_PARKS.flatMap(({ cars = [] }) => cars.map((car) => ({ ...car, paint: random() })))]
}

function trace(ctx: CanvasRenderingContext2D, points: MapPoint[]) {
  ctx.beginPath()
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
}

function drawCarPark(ctx: CanvasRenderingContext2D, { lot, bays }: (typeof BAYS)[number]) {
  trace(ctx, lot.points)
  ctx.closePath()
  ctx.fillStyle = ctx.strokeStyle = lot.color ?? '#a3abb0'
  ctx.lineWidth = lot.color ? 2 : 8
  ctx.lineJoin = 'round'
  ctx.fill()
  ctx.stroke()

  ctx.strokeStyle = '#fbfaf4'
  ctx.lineWidth = 1.1
  ctx.lineJoin = 'miter'
  for (const { at, head, along } of bays) {
    const deep: MapPoint = [(at[0] - head[0]) * 2, (at[1] - head[1]) * 2]
    const half: MapPoint = [(along[0] * BAY_WIDTH) / 2, (along[1] * BAY_WIDTH) / 2]
    const a: MapPoint = [head[0] - half[0], head[1] - half[1]]
    const b: MapPoint = [head[0] + half[0], head[1] + half[1]]
    trace(ctx, [[a[0] + deep[0], a[1] + deep[1]], a, b, [b[0] + deep[0], b[1] + deep[1]]])
    ctx.stroke()
  }

  // The modelled roads lie over the paint, up to their kerbs. The beds show the grass.
  ctx.globalCompositeOperation = 'destination-out'
  for (const bed of lot.beds ?? []) {
    trace(ctx, bed)
    ctx.closePath()
    ctx.fill()
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const road of [...ROADS, ...LANES_3D]) {
    trace(ctx, road.points)
    ctx.lineWidth = road.width
    ctx.stroke()
  }
}

function drawTrack(ctx: CanvasRenderingContext2D) {
  const { centre, halfWidth, halfStraight, laneBand } = TRACK
  const [cx, cy] = centre
  const oval = (inset: number) => {
    const r = halfWidth - inset
    ctx.beginPath()
    ctx.roundRect(cx - r, cy - halfStraight - r, r * 2, (halfStraight + r) * 2, r)
  }
  oval(0)
  ctx.fillStyle = '#d97c4f'
  ctx.fill()
  ctx.strokeStyle = '#fbf3e6'
  ctx.lineWidth = 0.9
  for (let lane = 0; lane <= 6; lane++) {
    oval(1 + (lane * (laneBand - 2)) / 6)
    ctx.stroke()
  }

  oval(laneBand)
  ctx.save()
  ctx.clip()
  for (let i = -9; i < 9; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#6fb544' : '#62a63b'
    ctx.fillRect(cx - halfWidth, cy + i * 26, halfWidth * 2, 26.5)
  }
  ctx.restore()

  // Pitch lines, at real size inside the track.
  const w = 122
  const h = 252
  const top = cy - h / 2
  const bottom = cy + h / 2
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#ffffff'
  ctx.strokeRect(cx - w / 2, top, w, h)
  trace(ctx, [[cx - w / 2, cy], [cx + w / 2, cy]])
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, 21, 0, Math.PI * 2)
  ctx.stroke()
  for (const [line, into] of [[top, 1], [bottom, -1]] as const) {
    ctx.strokeRect(cx - 41, line, 82, into * 38)
    ctx.strokeRect(cx - 19, line, 38, into * 13)
    ctx.beginPath()
    ctx.arc(cx, line + into * 38, 14, into > 0 ? 0 : Math.PI, into > 0 ? Math.PI : Math.PI * 2)
    ctx.stroke()
  }
}

/** Fills the court's slab, then draws each playing area on it. */
function drawCourt(ctx: CanvasRenderingContext2D, { id, corner, size, count }: Court) {
  const [x, y] = corner
  const [w, h] = size
  const apron = { basketball: '#3f7f8c', volleyball: '#4d8f6a' }[id]
  const inner = { basketball: '#c8604a', volleyball: '#e0a24c' }[id]
  ctx.fillStyle = apron
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = '#fff6ee'
  ctx.lineWidth = 1

  for (let i = 0; i < count; i++) {
    if (id === 'basketball') {
      // Two courts of 15 by 28 metres, side by side.
      const [cw, ch] = [37, 74]
      const cx = x + (w / count) * (i + 0.5)
      const cy = y + h / 2
      ctx.fillStyle = inner
      ctx.fillRect(cx - cw / 2, cy - ch / 2, cw, ch)
      ctx.strokeRect(cx - cw / 2, cy - ch / 2, cw, ch)
      trace(ctx, [[cx - cw / 2, cy], [cx + cw / 2, cy]])
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, 5, 0, Math.PI * 2)
      ctx.stroke()
      for (const into of [1, -1]) {
        const base = cy - (into * ch) / 2
        ctx.fillStyle = apron
        ctx.fillRect(cx - 6.5, base, 13, into * 15)
        ctx.strokeRect(cx - 6.5, base, 13, into * 15)
        ctx.beginPath()
        ctx.arc(cx, base + into * 4, 16.5, into > 0 ? 0 : Math.PI, into > 0 ? Math.PI : Math.PI * 2)
        ctx.stroke()
      }
    } else {
      // Three courts of 18 by 9 metres, one below the other.
      const [cw, ch] = [48, 24]
      const cy = y + (h / count) * (i + 0.5)
      const cx = x + w / 2
      ctx.fillStyle = inner
      ctx.fillRect(cx - cw / 2, cy - ch / 2, cw, ch)
      ctx.strokeRect(cx - cw / 2, cy - ch / 2, cw, ch)
      for (const line of [-8, 0, 8]) {
        trace(ctx, [[cx + line, cy - ch / 2], [cx + line, cy + ch / 2]])
        ctx.stroke()
      }
    }
  }
}

/** Everything painted flat on the grass: sports ground and car parks. */
export function paintings(): Painting[] {
  const { centre, halfWidth, halfStraight } = TRACK
  const reach = halfStraight + halfWidth
  return [
    {
      id: 'track',
      x: centre[0] - halfWidth - 1,
      y: centre[1] - reach - 1,
      w: halfWidth * 2 + 2,
      h: reach * 2 + 2,
      lift: TRACK_LIFT + 0.01,
      draw: drawTrack,
    },
    ...COURTS.map((court) => ({
      id: court.id,
      x: court.corner[0],
      y: court.corner[1],
      w: court.size[0],
      h: court.size[1],
      lift: COURT_LIFT + 0.01,
      draw: (ctx: CanvasRenderingContext2D) => drawCourt(ctx, court),
    })),
    ...BAYS.map((park) => {
      const xs = park.lot.points.map((p) => p[0])
      const ys = park.lot.points.map((p) => p[1])
      const x = Math.min(...xs) - 6
      const y = Math.min(...ys) - 6
      return {
        id: park.lot.id,
        x,
        y,
        w: Math.max(...xs) + 6 - x,
        h: Math.max(...ys) + 6 - y,
        // Just under the roads.
        lift: 0.03,
        draw: (ctx: CanvasRenderingContext2D) => drawCarPark(ctx, park),
      }
    }),
  ]
}

export function createPaintTexture(painting: Painting): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(painting.w * DETAIL)
  canvas.height = Math.ceil(painting.h * DETAIL)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  ctx.scale(DETAIL, DETAIL)
  ctx.translate(-painting.x, -painting.y)
  painting.draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
