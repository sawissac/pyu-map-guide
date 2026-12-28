import * as THREE from 'three'
import { COURTS, TRACK, type Court } from '../data/campus'
import { COURT_LIFT, TRACK_LIFT } from './groundPaint'
import { bar, block, merged, tinted, type Point3 } from './parts'
import { SCALE, toWorld } from './space'

const POST = '#f6f4ec'
const MAST = '#8f9a9d'
const NET = '#dfe6e4'

/** Mast positions beside the pitch. OpenStreetMap does not map them, so they are a guess. */
const MASTS = [-1, 1].flatMap((side) =>
  [-1, 1].map((end) => ({
    x: TRACK.centre[0] + side * (TRACK.halfWidth + 7),
    y: TRACK.centre[1] + end * TRACK.halfStraight * 0.86,
    side,
  })),
)
const MAST_HEIGHT = 6.4

function trackSlab() {
  const [x, z] = toWorld(TRACK.centre)
  const r = TRACK.halfWidth * SCALE
  const s = TRACK.halfStraight * SCALE
  const shape = new THREE.Shape()
  shape.absarc(0, s, r, 0, Math.PI, false)
  shape.absarc(0, -s, r, Math.PI, Math.PI * 2, false)
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: TRACK_LIFT, bevelEnabled: false, curveSegments: 40 })
  return tinted(geometry.rotateX(-Math.PI / 2).translate(x, 0, z), '#c4b8a4')
}

/** A football goal, a little oversized so it reads from across the set. `into` points from the line into the pitch. */
function goal(x: number, z: number, into: number) {
  const half = 1.35
  const height = 1.05
  const depth = -0.7 * into
  const y = TRACK_LIFT
  const parts = [
    bar([x - half, y, z], [x - half, y + height, z], 0.07, POST),
    bar([x + half, y, z], [x + half, y + height, z], 0.07, POST),
    bar([x - half, y + height, z], [x + half, y + height, z], 0.07, POST),
  ]
  for (let i = 0; i <= 8; i++) {
    const nx = x - half + (half * 2 * i) / 8
    parts.push(bar([nx, y + height, z], [nx, y, z + depth], 0.016, NET, 3))
  }
  for (let i = 1; i <= 4; i++) {
    const t = i / 4
    parts.push(bar([x - half, y + height * (1 - t), z + depth * t], [x + half, y + height * (1 - t), z + depth * t], 0.016, NET, 3))
  }
  return parts
}

/** `into` points from the baseline into the court. */
function hoop(x: number, z: number, into: number) {
  const ring = tinted(new THREE.TorusGeometry(0.13, 0.025, 5, 12).rotateX(Math.PI / 2), '#e8782a')
  ring.translate(x, COURT_LIFT + 0.98, z + into * 0.36)
  return [
    bar([x, COURT_LIFT, z - into * 0.25], [x, 1.15, z - into * 0.25], 0.06, MAST),
    bar([x, 1.15, z - into * 0.25], [x, 1.25, z + into * 0.12], 0.05, MAST),
    block([x, COURT_LIFT + 0.9, z + into * 0.16], [0.78, 0.5, 0.05], POST),
    ring,
  ]
}

function volleyballNet(x: number, z: number) {
  const half = 1.35
  const top = COURT_LIFT + 0.85
  const parts = [
    bar([x, COURT_LIFT, z - half], [x, top, z - half], 0.05, MAST),
    bar([x, COURT_LIFT, z + half], [x, top, z + half], 0.05, MAST),
    bar([x, top - 0.03, z - half], [x, top - 0.03, z + half], 0.035, POST, 4),
    bar([x, top - 0.36, z - half], [x, top - 0.36, z + half], 0.025, POST, 4),
  ]
  for (let i = 1; i < 12; i++) {
    const nz = z - half + (half * 2 * i) / 12
    parts.push(bar([x, top, nz], [x, top - 0.36, nz], 0.012, NET, 3))
  }
  return parts
}

/** Height of the fence around a court, and the width of its gate, in world units. */
const FENCE_HEIGHT = 0.95
const GATE = 1.3

/** Posts, rails and wires around a court, open at the gate. */
function courtFence({ corner, size, gate }: Court) {
  const inset = 1.2
  const [west, north] = toWorld([corner[0] + inset, corner[1] + inset])
  const [east, south] = toWorld([corner[0] + size[0] - inset, corner[1] + size[1] - inset])
  const gateX = gate.side === 'west' ? west : east
  const wallX = gate.side === 'west' ? east : west
  const [, gateZ] = toWorld([0, gate.at])
  const [low, high] = [COURT_LIFT, COURT_LIFT + FENCE_HEIGHT]
  const runs: [from: [number, number], to: [number, number]][] = [
    [[west, north], [east, north]],
    [[west, south], [east, south]],
    [[wallX, north], [wallX, south]],
    [[gateX, north], [gateX, gateZ - GATE / 2]],
    [[gateX, gateZ + GATE / 2], [gateX, south]],
  ]
  const parts = runs.flatMap(([from, to]) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const wires = Math.round(length / 0.28)
    const at = (i: number, y: number): Point3 => [from[0] + ((to[0] - from[0]) * i) / wires, y, from[1] + ((to[1] - from[1]) * i) / wires]
    const rails = [low + 0.1, (low + high) / 2, high].map((y) => bar(at(0, y), at(wires, y), 0.025, NET, 4))
    const uprights = Array.from({ length: wires + 1 }, (_, i) =>
      i % 5 === 0 || i === wires ? bar(at(i, low), at(i, high + 0.05), 0.045, MAST, 5) : bar(at(i, low + 0.1), at(i, high), 0.012, NET, 3),
    )
    return [...rails, ...uprights]
  })
  // The gate posts are higher and carry a beam, so the way in shows from afar.
  const [one, two] = [gateZ - GATE / 2, gateZ + GATE / 2]
  return [
    ...parts,
    ...[one, two].map((z) => bar([gateX, low, z], [gateX, high + 0.4, z], 0.07, POST, 6)),
    bar([gateX, high + 0.4, one - 0.07], [gateX, high + 0.4, two + 0.07], 0.06, POST, 6),
  ]
}

/** Everything that stands on the sport field, as one mesh. */
export function createSportFieldGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [trackSlab()]
  const [cx, cz] = toWorld(TRACK.centre)

  parts.push(...goal(cx, cz - 12.6, 1), ...goal(cx, cz + 12.6, -1))
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = cx + sx * 6.1
      const z = cz + sz * 12.6
      parts.push(bar([x, TRACK_LIFT, z], [x, TRACK_LIFT + 0.6, z], 0.025, POST, 4))
      parts.push(block([x + 0.13, TRACK_LIFT + 0.4, z], [0.26, 0.18, 0.02], '#e8782a'))
    }
  }

  for (const court of COURTS) {
    const { id, corner, size, count } = court
    const [x, z] = toWorld([corner[0] + size[0] / 2, corner[1] + size[1] / 2])
    const w = size[0] * SCALE
    const d = size[1] * SCALE
    parts.push(block([x, 0, z], [w, COURT_LIFT, d], '#b5ab98'))
    for (let i = 0; i < count; i++) {
      const slot = (i + 0.5) / count - 0.5
      if (id === 'basketball') parts.push(...hoop(x + slot * w, z - 3.7, 1), ...hoop(x + slot * w, z + 3.7, -1))
      if (id === 'volleyball') parts.push(...volleyballNet(x, z + slot * d))
    }
    parts.push(...courtFence(court))
  }

  for (const mast of MASTS) {
    const [x, z] = toWorld([mast.x, mast.y])
    parts.push(bar([x, 0, z], [x, MAST_HEIGHT, z], 0.11, MAST, 8))
    parts.push(block([x, 0, z], [0.5, 0.22, 0.5], '#a9a394'))
    parts.push(tinted(new THREE.BoxGeometry(0.16, 0.95, 1.9).rotateZ(mast.side * 0.4).translate(x, MAST_HEIGHT, z), MAST))
  }
  return merged(parts)
}

/** The lamps on the masts. A mesh of their own, since they light up at night. */
export function createLampGeometry(): THREE.BufferGeometry {
  return merged(
    MASTS.flatMap((mast) => {
      const [x, z] = toWorld([mast.x, mast.y])
      return [-0.62, 0, 0.62].flatMap((dz) =>
        [-0.22, 0.22].map((dy) =>
          tinted(
            new THREE.BoxGeometry(0.08, 0.34, 0.5)
              .translate(-mast.side * 0.11, dy, dz)
              .rotateZ(mast.side * 0.4)
              .translate(x, MAST_HEIGHT, z),
            '#ffffff',
          ),
        ),
      )
    }),
  )
}
