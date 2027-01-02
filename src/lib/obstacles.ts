import { FLAGPOLE } from '../data/campus'
import { ROADS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { onAddedPlot } from './addedPlots'
import { bridgeHeight } from './bridges'
import { roofTop } from './buildingGeometry'
import { addedPlots } from './campusData'
import { BODY, carSpots } from './character'
import { roadFences } from './fences'
import { sampleGround } from './groundField'
import { parkedCars } from './groundPaint'
import { BUILDINGS } from './plainBuildings'
import { partyInTheWay } from './parties'
import { campusPlanting } from './planting'
import { EAVES } from './roofGeometry'
import { SCALE, mapOutline, pointInPolygon, toMap, toWorld } from './space'

/*
 * What the character bumps into: walls, water away from its bridges, the edge of the map, and whatever stands on the
 * ground. Only the character minds any of it. In world units.
 */

/** A stretch of something solid, with round ends. A post or a trunk is one with both ends in one place. */
type Solid = { ax: number; az: number; bx: number; bz: number; radius: number }

/** Side of the squares the solids are sorted by. */
const CELL = 4
const PROP_RADIUS = { bench: 0.45, lamp: 0.16, signpost: 0.2, rock: 0.45, flowerbed: 0.55, fountain: 0.95, statue: 0.4 }
/** How close a moving car lets the character come. */
const CAR_ROOM = 0.55

let solids: Map<string, Solid[]> | null = null

function layOut() {
  const cells = new Map<string, Solid[]>()
  const add = (solid: Solid) => {
    const reach = solid.radius + BODY
    for (let i = Math.floor((Math.min(solid.ax, solid.bx) - reach) / CELL); i <= Math.floor((Math.max(solid.ax, solid.bx) + reach) / CELL); i++) {
      for (let j = Math.floor((Math.min(solid.az, solid.bz) - reach) / CELL); j <= Math.floor((Math.max(solid.az, solid.bz) + reach) / CELL); j++) {
        const key = `${i},${j}`
        const cell = cells.get(key)
        if (cell) cell.push(solid)
        else cells.set(key, [solid])
      }
    }
  }
  const post = (x: number, z: number, radius: number) => add({ ax: x, az: z, bx: x, bz: z, radius })

  const { trees, bushes, props } = campusPlanting()
  // Only the trunk of a tree is in the way.
  for (const tree of trees) post(tree.x, tree.z, 0.22 * tree.scale)
  for (const bush of bushes) post(bush.x, bush.z, 0.4 * bush.scale)
  for (const prop of props) post(prop.x, prop.z, PROP_RADIUS[prop.kind] * prop.scale)
  post(...toWorld(FLAGPOLE), 0.35)
  for (const { from, to } of roadFences().flat()) {
    const [[ax, az], [bx, bz]] = [toWorld(from), toWorld(to)]
    add({ ax, az, bx, bz, radius: 0.06 })
  }
  for (const car of parkedCars()) {
    const [x, z] = toWorld(car.at)
    const angle = (-car.heading * Math.PI) / 180
    const [dx, dz] = [Math.cos(angle) * 0.34, -Math.sin(angle) * 0.34]
    add({ ax: x - dx, az: z - dz, bx: x + dx, bz: z + dz, radius: 0.32 })
  }
  return cells
}

const EDGE: MapPoint[] = mapOutline()

function segmentDistance(x: number, z: number, { ax, az, bx, bz }: Solid) {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

/** Whether a character there would hang over the edge of the map. */
export function offMap(x: number, z: number) {
  return [[BODY, 0], [-BODY, 0], [0, BODY], [0, -BODY]].some(([dx, dz]) => !pointInPolygon(...toMap(x + dx, z + dz), EDGE))
}

/** Whether the character cannot stand at a point. */
export function blocked(x: number, z: number) {
  if (offMap(x, z)) return true
  const ground = sampleGround(...toMap(x, z))
  if (ground.building < BODY * 0.85) return true
  if (ground.water < BODY * 0.5 && bridgeHeight(x, z) === 0) return true
  if (addedPlots().some((plot) => onAddedPlot(plot, toMap(x, z), (BODY * 0.85) / SCALE, false))) return true
  if (partyInTheWay(x, z, BODY * 0.8)) return true
  solids ??= layOut()
  return !!solids.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some((solid) => segmentDistance(x, z, solid) < solid.radius + BODY * 0.8)
}

/** Ways to try when the way ahead is shut, in radians off it. This is what lets them slide along a wall. */
const WAYS = [0, 0.45, -0.45, 0.9, -0.9, 1.3, -1.3]

/** Which way the thing at a blocked spot faces, as seen by something that came at it going `dx`, `dz`. */
function facing(x: number, z: number, dx: number, dz: number): [x: number, z: number] {
  let [ox, oz] = [0, 0]
  for (let i = 0; i < 16; i++) {
    const [cos, sin] = [Math.cos((i / 16) * Math.PI * 2), Math.sin((i / 16) * Math.PI * 2)]
    if (!blocked(x + cos * 0.3, z + sin * 0.3)) continue
    ox -= cos
    oz -= sin
  }
  // Nothing to go by, or it points along the way in: straight back.
  if (Math.hypot(ox, oz) < 0.5 || ox * dx + oz * dz > 0) [ox, oz] = [-dx, -dz]
  const long = Math.hypot(ox, oz) || 1
  return [ox / long, oz / long]
}

/** Which way what stands on the way from here faces, or null where the whole way is clear. */
export function meets(x: number, z: number, dx: number, dz: number): [x: number, z: number] | null {
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.15)
  for (let i = 0; i < steps; i++) {
    const [nx, nz] = [x + dx / steps, z + dz / steps]
    // Something that is already stuck is not met again: it is let out.
    if (!blocked(x, z) && blocked(nx, nz)) return facing(nx, nz, dx, dz)
    ;[x, z] = [nx, nz]
  }
  return null
}

/** Moves the character from a point by up to `dx`, `dz`, stopping or sliding where something is in the way. */
export function travel(x: number, z: number, dx: number, dz: number): [x: number, z: number] {
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.15)
  for (let i = 0; i < steps; i++) {
    const [sx, sz] = [dx / steps, dz / steps]
    // Already stuck in something, such as a car that drove up: let it out.
    const stuck = blocked(x, z)
    const way = WAYS.find((turn) => {
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
      return stuck || !blocked(x + (sx * cos - sz * sin) * cos, z + (sx * sin + sz * cos) * cos)
    })
    if (way === undefined) break
    const [cos, sin] = [Math.cos(way), Math.sin(way)]
    x += (sx * cos - sz * sin) * cos
    z += (sx * sin + sz * cos) * cos
  }
  return [x, z]
}

/** Shoves the character out of the way of the cars on the road. */
export function dodgeCars(x: number, z: number): [x: number, z: number] {
  const room = BODY + CAR_ROOM
  for (let i = 0; i < carSpots.length; i += 2) {
    const [dx, dz] = [x - carSpots[i], z - carSpots[i + 1]]
    const away = Math.hypot(dx, dz)
    if (away >= room || away === 0) continue
    const [nx, nz] = [carSpots[i] + (dx / away) * room, carSpots[i + 1] + (dz / away) * room]
    if (!blocked(nx, nz)) [x, z] = [nx, nz]
  }
  return [x, z]
}

/** The free point nearest to one, to put the character down on. */
export function freeSpot(x: number, z: number): [x: number, z: number] {
  for (let radius = 0; radius < 80; radius += 0.6) {
    const ways = Math.max(1, Math.round(radius * 5))
    for (let i = 0; i < ways; i++) {
      const angle = (i / ways) * Math.PI * 2
      const [px, pz] = [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius]
      if (!blocked(px, pz)) return [px, pz]
    }
  }
  return [x, z]
}

/**
 * Where to put the character down for someone looking at a point: on the nearest road, heading along it, whichever way is
 * closer to the way they look. A road gives room to set off, where the point itself may be a roof.
 */
export function startAt(x: number, z: number, looking: number): { x: number; z: number; heading: number } {
  let best = { x, z, heading: looking, away: Infinity }
  for (const road of ROADS) {
    for (let i = 1; i < road.points.length; i++) {
      const [[ax, az], [bx, bz]] = [toWorld(road.points[i - 1]), toWorld(road.points[i])]
      const [dx, dz] = [bx - ax, bz - az]
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      const [px, pz] = [ax + dx * t, az + dz * t]
      const away = Math.hypot(px - x, pz - z)
      if (away >= best.away || blocked(px, pz)) continue
      // The character faces -z when its heading is 0.
      const along = Math.atan2(-dx, -dz)
      best = { x: px, z: pz, heading: Math.cos(along - looking) < 0 ? along + Math.PI : along, away }
    }
  }
  if (best.away === Infinity) [best.x, best.z] = freeSpot(x, z)
  return best
}

/** How far beyond its eaves a camera still counts as in a building, in world units. */
const LEDGE = 0.5

const EAVES_REACH = 2.5

type Top = { points: [number, number][]; top: number; west: number; east: number; north: number; south: number }

let tops: Top[] | null = null

/**
 * Height of whatever building stands over a point, or within `ledge` of it, or zero in the open. With a `ledge` below
 * zero, the point has to be that far in from the edge of the roof.
 */
export function wallTop(x: number, z: number, ledge = LEDGE) {
  const added = addedPlots().find((plot) => onAddedPlot(plot, toMap(x, z), (EAVES + ledge) / SCALE, false))
  // The roof is never steeper than half its depth.
  if (added) return (added.height + added.half[1]) * SCALE
  // Eaves stand out well past the walls the ground is measured from.
  if (sampleGround(...toMap(x, z)).building >= EAVES_REACH) return 0
  tops ??= BUILDINGS.map((building) => {
    const middle: MapPoint = [
      building.points.reduce((sum, p) => sum + p[0], 0) / building.points.length,
      building.points.reduce((sum, p) => sum + p[1], 0) / building.points.length,
    ]
    // The middle of a bent building may be out in the open, so it is asked halfway to each corner too.
    const spots = [middle, ...building.points.map((p): MapPoint => [(p[0] + middle[0]) / 2, (p[1] + middle[1]) / 2])]
    const top = Math.max(building.height * SCALE, ...spots.map((at) => roofTop(building, at)))
    const points = building.roofPoints.map((p) => toWorld(p))
    const [xs, zs] = [points.map((p) => p[0]), points.map((p) => p[1])]
    return { points, top, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) }
  })
  let highest = 0
  for (const { points, top, west, east, north, south } of tops) {
    if (top <= highest || x < west - ledge || x > east + ledge || z < north - ledge || z > south + ledge) continue
    const near = points.some(([ax, az], i) => {
      const [bx, bz] = points[(i + 1) % points.length]
      return segmentDistance(x, z, { ax, az, bx, bz, radius: 0 }) < Math.abs(ledge)
    })
    // Near the edge is in, with a ledge outside it, and out with one inside it.
    if (ledge > 0 ? near || pointInPolygon(x, z, points) : !near && pointInPolygon(x, z, points)) highest = top
  }
  return highest
}
