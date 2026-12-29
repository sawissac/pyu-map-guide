import * as THREE from 'three'
import { COURTS, LANDMARKS, TRACK } from '../data/campus'
import type { MapPoint } from '../data/types'
import { campusData } from './campusData'
import { roofTop } from './buildingGeometry'
import { BUILDINGS } from './plainBuildings'
import { SCALE, toWorld } from './space'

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

/** Half the side of the square of ground that stands for a building without a shape, in reference pixels. */
const PLAIN = 45

/** How high the marker of such a building hangs: just over the ground, or over the frame that goes up there. */
const PLAIN_TOP = 0.8
const FRAME_TOP = 4

function plainSubject([x, y]: MapPoint, top: number): Subject {
  const corners = [[x - PLAIN, y - PLAIN], [x + PLAIN, y - PLAIN], [x + PLAIN, y + PLAIN], [x - PLAIN, y + PLAIN]].map((p) => {
    const [cx, cz] = toWorld(p as MapPoint)
    return new THREE.Vector3(cx, 0, cz)
  })
  const [wx, wz] = toWorld([x, y])
  return { centre: new THREE.Vector3(wx, 0, wz), reach: PLAIN * 2 * SCALE, roof: new THREE.Vector3(wx, top, wz), corners }
}

/** Where a landmark stands, and how big it is. */
export function subjectFor(id: string | null): Subject | null {
  if (!id) return null
  // Added in the dashboard, where it can also be moved.
  const added = campusData().landmarks.find((l) => l.id === id && l.at)
  if (added?.at) {
    const top = added.underConstruction ? FRAME_TOP : PLAIN_TOP
    const key = `${id} ${added.at.join()} ${top}`
    if (!known.has(key)) known.set(key, plainSubject(added.at, top))
    return known.get(key) ?? null
  }
  if (!known.has(id)) known.set(id, id === 'sport-field' ? sportField() : buildingSubject(id))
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
