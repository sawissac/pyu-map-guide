import * as THREE from 'three'
import { ROADS } from '../data/roads'
import type { MapPoint } from '../data/types'
import { sampleGround } from './groundField'
import { Model, UP, V } from './model'
import { SCALE, toMap, toWorld } from './space'
import { LAKE_DECKS } from './vCommunity'
import { WATER_DROP } from './waterGlsl'

/*
 * A bridge wherever a road or a footpath crosses water: humped stone under roads, and planks on piles for footpaths.
 * The crossings are found on the map, so a new road gets its bridge by itself. In world units.
 */

/** How far a bridge carries on past the water on both sides, in reference pixels. */
const BANK = 10
const PIECES = 20
const PARAPET = 0.24

const STONES = ['#b9ad9a', '#a89c8a'].map((hex) => new THREE.Color(hex))
const DECK = new THREE.Color('#c4bcae')
const COPING = new THREE.Color('#d6cfc0')
const PLANKS = ['#a9794f', '#966843'].map((hex) => new THREE.Color(hex))
const WOOD = new THREE.Color('#6f4c31')

type Bridge = {
  /** Middle of one end, and unit vector to the other, in world x and z. */
  from: [x: number, z: number]
  along: [x: number, z: number]
  long: number
  wide: number
  rise: number
  /** Half the share of the length that is over water. */
  open: number
  wooden: boolean
}

function crossings(): Bridge[] {
  return ROADS.flatMap((road) => {
    const found: Bridge[] = []
    let wet: { from: MapPoint; to: MapPoint } | null = null
    const span = () => {
      if (!wet) return
      const [[ax, az], [bx, bz]] = [toWorld(wet.from), toWorld(wet.to)]
      const over = Math.hypot(bx - ax, bz - az)
      const long = over + BANK * SCALE * 2
      const along: [number, number] = [(bx - ax) / over, (bz - az) / over]
      const wooden = road.kind === 'path'
      found.push({
        from: [ax - along[0] * BANK * SCALE, az - along[1] * BANK * SCALE],
        along,
        long,
        wide: (road.width + 1) * SCALE,
        rise: Math.min(wooden ? 0.2 : 0.42, long * 0.08),
        open: over / long / 2,
        wooden,
      })
      wet = null
    }
    for (let i = 1; i < road.points.length; i++) {
      const [a, b] = [road.points[i - 1], road.points[i]]
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))
      for (let k = 0; k <= steps; k++) {
        const at: MapPoint = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]
        if (sampleGround(...at).water >= 0) span()
        else if (wet) wet.to = at
        else wet = { from: at, to: at }
      }
    }
    span()
    // A road that only clips a bank by a few pixels needs no bridge.
    return found.filter((bridge) => bridge.open * bridge.long > 0.2)
  })
}

const BRIDGES = crossings()

/** Height of the deck, `s` of the way along. */
const deck = ({ rise }: Bridge, s: number) => 0.04 + rise * Math.sin(Math.PI * s) ** 2

/** Height of a bridge at a point of the world, or zero off them. */
export function bridgeHeight(x: number, z: number) {
  for (const bridge of BRIDGES) {
    const [dx, dz] = [x - bridge.from[0], z - bridge.from[1]]
    const s = (dx * bridge.along[0] + dz * bridge.along[1]) / bridge.long
    const off = Math.abs(dx * bridge.along[1] - dz * bridge.along[0])
    if (s > 0 && s < 1 && off < bridge.wide / 2) return deck(bridge, s)
  }
  return 0
}

function build(model: Model, bridge: Bridge) {
  const { from, along, long, wide, open } = bridge
  const side = V(-along[1], 0, along[0])
  const at = (s: number, across: number, y: number) =>
    V(from[0] + along[0] * long * s + side.x * across, y, from[1] + along[1] * long * s + side.z * across)
  /** The underside of the arch: clear of the water in the middle, down to the ground at its feet. */
  const arch = (s: number) => {
    const t = (s - 0.5) / open
    return Math.abs(t) < 1 ? Math.max(0, Math.min((deck(bridge, 0.5) - 0.12) * Math.sqrt(1 - t * t), deck(bridge, s) - 0.07)) : 0
  }

  for (let i = 0; i < PIECES; i++) {
    const [a, b] = [i / PIECES, (i + 1) / PIECES]
    model.flat([at(a, -wide / 2, deck(bridge, a)), at(b, -wide / 2, deck(bridge, b)), at(b, wide / 2, deck(bridge, b)), at(a, wide / 2, deck(bridge, a))], UP, DECK)
    for (const way of [-1, 1]) {
      const edge = (way * wide) / 2
      const out = side.clone().multiplyScalar(way)
      model.flat([at(a, edge, arch(a)), at(b, edge, arch(b)), at(b, edge, deck(bridge, b)), at(a, edge, deck(bridge, a))], out, STONES[i % 2])
      // The stones of the arch, the parapet, and its coping.
      if (arch(a) > 0 || arch(b) > 0) model.beam(at(a, edge + way * 0.02, arch(a)), at(b, edge + way * 0.02, arch(b)), 0.06, 0.07, COPING)
      model.beam(at(a, edge, deck(bridge, a) + PARAPET / 2), at(b, edge, deck(bridge, b) + PARAPET / 2), 0.11, PARAPET, STONES[(i + 1) % 2])
      model.beam(at(a, edge, deck(bridge, a) + PARAPET + 0.025), at(b, edge, deck(bridge, b) + PARAPET + 0.025), 0.17, 0.05, COPING)
    }
  }
  for (const s of [0, 0.5, 1]) {
    for (const way of [-1, 1]) {
      const foot = at(s, (way * wide) / 2, 0)
      model.post(foot.x, foot.z, 0, deck(bridge, s) + PARAPET + 0.12, 0.2, COPING)
    }
  }
}

const PILE = 0.08
/** How many gaps there are between the posts of a wooden bridge. */
const postsOf = ({ long }: Bridge) => Math.max(2, Math.round(long / 0.9))

/** Boards across two bearers, on piles that stand in the water, with a rail on both sides. */
function buildWooden(model: Model, bridge: Bridge) {
  const { from, along, long, wide } = bridge
  const side = V(-along[1], 0, along[0])
  const at = (s: number, across: number, y: number) =>
    V(from[0] + along[0] * long * s + side.x * across, y, from[1] + along[1] * long * s + side.z * across)

  const boards = Math.round(long / 0.2)
  for (let i = 0; i < boards; i++) {
    const [a, b] = [i / boards, (i + 0.86) / boards]
    const y = (s: number) => deck(bridge, s) + 0.04
    model.flat([at(a, -wide / 2, y(a)), at(b, -wide / 2, y(b)), at(b, wide / 2, y(b)), at(a, wide / 2, y(a))], UP, PLANKS[(i * 7) % 3 ? 0 : 1])
  }
  const posts = postsOf(bridge)
  for (const way of [-1, 1]) {
    const edge = (way * wide) / 2
    for (let i = 0; i < PIECES; i++) {
      const [a, b] = [i / PIECES, (i + 1) / PIECES]
      model.beam(at(a, edge * 0.92, deck(bridge, a)), at(b, edge * 0.92, deck(bridge, b)), 0.09, 0.08, WOOD)
      for (const high of [0.2, 0.34]) model.beam(at(a, edge, deck(bridge, a) + high), at(b, edge, deck(bridge, b) + high), 0.05, 0.05, high > 0.3 ? PLANKS[0] : WOOD)
    }
    for (let i = 0; i <= posts; i++) {
      const s = i / posts
      const foot = at(s, edge, 0)
      model.post(foot.x, foot.z, 0, deck(bridge, s) + 0.4, PILE, WOOD)
    }
  }
}

/** All the bridges as one shape. */
export function createBridges(): THREE.BufferGeometry {
  const model = new Model(0)
  for (const bridge of BRIDGES) (bridge.wooden ? buildWooden : build)(model, bridge)
  return model.build(0, 0)
}

/** What the wooden bridges and the platform on the lake stand on, from the lawn's height down to the water. */
export function createPiles(): THREE.BufferGeometry {
  const model = new Model(0)
  const stand = (x: number, z: number) => {
    if (sampleGround(...toMap(x, z)).water < 0) model.post(x, z, -WATER_DROP, 0, PILE, WOOD)
  }
  for (const bridge of BRIDGES.filter(({ wooden }) => wooden)) {
    const { from, along, long, wide } = bridge
    const posts = postsOf(bridge)
    for (const across of [-wide / 2, wide / 2]) {
      for (let i = 0; i <= posts; i++) {
        const far = (long * i) / posts
        stand(from[0] + along[0] * far - along[1] * across, from[1] + along[1] * far + along[0] * across)
      }
    }
  }
  for (const corner of LAKE_DECKS.flat()) stand(...toWorld(corner))
  return model.build(0, 0)
}
