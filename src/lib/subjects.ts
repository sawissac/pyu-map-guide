import * as THREE from 'three'
import { COURTS, LANDMARKS, TRACK } from '../data/campus'
import type { MapPoint } from '../data/types'
import { campusData } from './campusData'
import type { AddedPlot } from './addedPlots'
import { addedTop } from './addedHouse'
import { roofTop } from './buildingGeometry'
import { BUILDINGS } from './plainBuildings'
import { JUNCTIONS } from './routes'
import { SHOTS } from './shots'
import { SCALE, toWorld } from './space'
import { TOWER_HEIGHT, TOWER_SPOTS } from './towers'

export type Subject = {
  /** Middle of the building, over all its wings. */
  centre: THREE.Vector3
  /** Longest side on the ground. */
  reach: number
  /** Point on the roof of the main wing. */
  roof: THREE.Vector3
  /** Every corner of its walls, on the ground. */
  corners: THREE.Vector3[]
  /** Where its close-up looks from, if not from the usual side. */
  azimuth?: number
  /** How near its close-up may come, as a share of the usual distance. */
  nearest?: number
  /** Shown in the middle of the picture, as no panel opens beside it. */
  alone?: boolean
}

/** The track and the courts below it. */
function sportField(): Subject {
  const reach = TRACK.halfStraight + TRACK.halfWidth
  const west = Math.min(TRACK.centre[0] - TRACK.halfWidth, ...COURTS.map((c) => c.corner[0]))
  const east = TRACK.centre[0] + TRACK.halfWidth
  const north = TRACK.centre[1] - reach
  const south = Math.max(...COURTS.map((c) => c.corner[1] + c.size[1]))
  const corners = ([[west, north], [east, north], [east, south], [west, south]] satisfies MapPoint[]).map((p) => {
    const [x, z] = toWorld(p)
    return new THREE.Vector3(x, 0, z)
  })
  const box = new THREE.Box3().setFromPoints(corners)
  const size = box.getSize(new THREE.Vector3())
  const [x, z] = toWorld(TRACK.centre)
  return { centre: box.getCenter(new THREE.Vector3()), reach: Math.max(size.x, size.z), roof: new THREE.Vector3(x, 0.4, z), corners }
}

const known = new Map<string, Subject | null>()

/** Half the side of the ground that a close-up of a building without a shape, or a small one, shows. In reference pixels. */
const PLAIN = 45

/** How high the marker hangs where there is no building, and over the frame of one that goes up. */
const PLAIN_TOP = 0.8
const FRAME_TOP = 4

function plainSubject([x, y]: MapPoint): Subject {
  const corners = [[x - PLAIN, y - PLAIN], [x + PLAIN, y - PLAIN], [x + PLAIN, y + PLAIN], [x - PLAIN, y + PLAIN]].map((p) => {
    const [cx, cz] = toWorld(p as MapPoint)
    return new THREE.Vector3(cx, 0, cz)
  })
  const [wx, wz] = toWorld([x, y])
  return { centre: new THREE.Vector3(wx, 0, wz), reach: PLAIN * 2 * SCALE, roof: new THREE.Vector3(wx, PLAIN_TOP, wz), corners }
}

/** Where close-ups look from, and how far round the front of a building may be before its close-up goes there. */
const USUAL = SHOTS.find(({ id }) => id === 'closeup')?.azimuth ?? 0
const SIDEWAYS = 55

/** A small building that was added, with its door in the picture. */
function addedSubject(plot: AddedPlot, building: boolean): Subject {
  const { centre, walls, out } = plot
  const [x, z] = toWorld(centre)
  const front = THREE.MathUtils.radToDeg(Math.atan2(out[0], out[1]))
  const round = THREE.MathUtils.euclideanModulo(front - USUAL + 180, 360) - 180
  return {
    centre: new THREE.Vector3(x, 0, z),
    reach: Math.max(...plot.half) * 2 * SCALE,
    nearest: 0.6,
    roof: new THREE.Vector3(x, building ? FRAME_TOP : addedTop(plot), z),
    corners: walls.map((p) => new THREE.Vector3(toWorld(p)[0], 0, toWorld(p)[1])),
    azimuth: Math.abs(round) > SIDEWAYS ? USUAL + round - Math.sign(round) * SIDEWAYS * 0.6 : undefined,
  }
}

/** Half the side of the ground around a mast that counts as its own, in world units. */
const MAST_GROUND = 3

function towerSubject({ x, z }: (typeof TOWER_SPOTS)[number]): Subject {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => new THREE.Vector3(x + sx * MAST_GROUND, 0, z + sz * MAST_GROUND))
  return {
    centre: new THREE.Vector3(x, TOWER_HEIGHT / 2, z),
    reach: MAST_GROUND * 2,
    nearest: 0.75,
    roof: new THREE.Vector3(x, TOWER_HEIGHT + 1.4, z),
    corners,
    alone: true,
  }
}

/** Where a landmark or a tower stands, and how big it is. Or where a junction is, with the ground around it. */
export function subjectFor(id: string | null): Subject | null {
  if (!id) return null
  // Added in the dashboard, where it can also be moved.
  const { landmarks, hiddenSites } = campusData()
  const added = [...landmarks, ...hiddenSites].find((l) => l.id === id && l.at)
  if (added?.at) {
    const { at, plot, underConstruction = false } = added
    const key = `${id} ${at.join()} ${JSON.stringify(plot)} ${underConstruction}`
    if (!known.has(key)) known.set(key, plot ? addedSubject(plot, underConstruction) : plainSubject(at))
    return known.get(key) ?? null
  }
  const tower = TOWER_SPOTS.find(({ placeId }) => placeId === id)
  const junction = JUNCTIONS.find((j) => j.id === id)
  if (!known.has(id)) known.set(id, tower ? towerSubject(tower) : junction ? plainSubject(junction.at) : id === 'sport-field' ? sportField() : buildingSubject(id))
  return known.get(id) ?? null
}

function buildingSubject(id: string): Subject | null {
  const building = LANDMARKS.find((b) => b.id === id)
  const main = BUILDINGS.find((b) => b.id === building?.footprints[0])
  if (!building || !main) return null

  const box = new THREE.Box3()
  const corners: THREE.Vector3[] = []
  for (const wing of BUILDINGS.filter((b) => building.footprints.includes(b.id))) {
    for (const point of wing.points) {
      const [x, z] = toWorld(point)
      corners.push(new THREE.Vector3(x, 0, z))
      box.expandByPoint(new THREE.Vector3(x, 0, z))
      box.expandByPoint(new THREE.Vector3(x, wing.height * SCALE, z))
    }
  }
  const size = box.getSize(new THREE.Vector3())

  // Centre of area, so the point lands on the roof of an L-shaped wing more often than the box centre does.
  let area = 0
  let cx = 0
  let cy = 0
  main.points.forEach(([x1, y1], i) => {
    const [x2, y2] = main.points[(i + 1) % main.points.length]
    const cross = x1 * y2 - x2 * y1
    area += cross
    cx += (x1 + x2) * cross
    cy += (y1 + y2) * cross
  })
  const middle: MapPoint = [cx / (3 * area), cy / (3 * area)]
  const [x, z] = toWorld(middle)
  const top = roofTop(main, middle)

  return {
    centre: box.getCenter(new THREE.Vector3()),
    reach: Math.max(size.x, size.z),
    roof: new THREE.Vector3(x, top, z),
    corners,
    azimuth: building.azimuth,
  }
}
