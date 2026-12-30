import * as THREE from 'three'
import { CHAPEL } from '../data/campus'
import { TOWERS } from '../data/towers'
import type { MapPoint } from '../data/types'
import { bar, block, merged, tinted } from './parts'
import { MAP_H, MAP_W, MAP_X, MAP_Y, toWorld } from './space'

export const TOWER_HEIGHT = 10
/** How far in from the edge of the board a mast stands, in reference pixels. */
const INSET = 80
/** Reference pixels to a metre. */
const PER_METRE = 2.65

/**
 * Latitude and longitude to reference pixels. Fitted to thirteen campus buildings as OpenStreetMap places them, and
 * good to about 15 metres near the campus.
 */
function fromLatLon(lat: number, lon: number): MapPoint {
  const east = (lon - 99.033) * 111320 * Math.cos((18.796 * Math.PI) / 180)
  const north = (lat - 18.796) * 110700
  return [2.66131 * east + 0.07119 * north + 1055.13, 0.02911 * east - 2.63883 * north + 715.4]
}

/** The part of the way from the chapel towards a spot that stays on the board. */
function onBoard([x, y]: MapPoint): MapPoint {
  const [fromX, fromY] = CHAPEL.centre
  const reach = (from: number, to: number, low: number, high: number) =>
    to > high ? (high - from) / (to - from) : to < low ? (low - from) / (to - from) : 1
  const t = Math.min(reach(fromX, x, MAP_X + INSET, MAP_X + MAP_W - INSET), reach(fromY, y, MAP_Y + INSET, MAP_Y + MAP_H - INSET))
  return [fromX + (x - fromX) * t, fromY + (y - fromY) * t]
}

/**
 * Each tower with where its mast stands on the model, and how far off it really is from the chapel. `placeId` is what it
 * goes by among everything on the map that can be pressed.
 */
export const TOWER_SPOTS = TOWERS.map((tower) => {
  const real = fromLatLon(tower.lat, tower.lon)
  const [x, z] = toWorld(onBoard(real))
  const metres = Math.hypot(real[0] - CHAPEL.centre[0], real[1] - CHAPEL.centre[1]) / PER_METRE
  return { ...tower, placeId: `tower-${tower.id}`, x, z, distance: `${(metres / 1000).toFixed(1)} km` }
})

export const isTower = (placeId: string | null) => TOWER_SPOTS.some((tower) => tower.placeId === placeId)

const RED = '#c4533c'
const WHITE = '#eee9dd'
const STEEL = '#8f9a9d'
/** Half the width of a mast at its foot and at its head. */
const FOOT = 0.85
const HEAD = 0.22
const BANDS = 5

/** A lattice mast at each spot, banded red and white, with its aerials at the head. */
export function createTowerGeometry(): THREE.BufferGeometry {
  return merged(
    TOWER_SPOTS.flatMap(({ x, z }) => {
      const corner = (i: number, level: number): [number, number, number] => {
        const half = FOOT + (HEAD - FOOT) * (level / BANDS)
        const [sx, sz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4]
        return [x + sx * half, (TOWER_HEIGHT * level) / BANDS, z + sz * half]
      }
      const lattice = Array.from({ length: BANDS }, (_, level) => {
        const color = level % 2 === 0 ? RED : WHITE
        return [0, 1, 2, 3].flatMap((i) => [
          bar(corner(i, level), corner(i, level + 1), 0.09, color),
          bar(corner(i, level), corner(i + 1, level + 1), 0.045, color, 4),
          bar(corner(i, level + 1), corner(i + 1, level + 1), 0.045, color, 4),
        ])
      }).flat()
      const aerials = [0, 1, 2].map((i) =>
        tinted(new THREE.BoxGeometry(0.22, 1, 0.1).translate(0, 0, 0.42).rotateY((i * Math.PI * 2) / 3).translate(x, TOWER_HEIGHT - 0.4, z), WHITE),
      )
      return [
        ...lattice,
        ...aerials,
        bar([x, TOWER_HEIGHT, z], [x, TOWER_HEIGHT + 1.4, z], 0.06, STEEL),
        block([x, 0, z], [FOOT * 2.4, 0.25, FOOT * 2.4], '#a9a394'),
      ]
    }),
  )
}
