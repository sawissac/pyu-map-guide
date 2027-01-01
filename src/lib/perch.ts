import { useSyncExternalStore } from 'react'
import { onAddedPlot } from './addedPlots'
import { bridgeHeight } from './bridges'
import { addedPlots } from './campusData'
import { sampleGround } from './groundField'
import { blocked, freeSpot } from './obstacles'
import { campusPlanting } from './planting'
import { toMap } from './space'

/*
 * Where the boy or the girl can sit down or go fishing: on a bench, and on the bank of a pond, a lake or a stream.
 * In world units, with angles as the character's `heading`.
 */

export type Doing = 'sit' | 'fish'

/** A place to sit. */
export type Perch = {
  x: number
  z: number
  /** Which way they face there. */
  facing: number
  /** How high the seat is over the ground. */
  seat: number
  /** How far ahead of them the float lies on the water. 0 where nobody can fish. */
  cast: number
  /** Where they stand once they get up. */
  exit: [x: number, z: number]
}

/** How near a bench is to sit on it, how high its seat is at size 1, and how far before it they get up. */
const BENCH = { reach: 1.15, seat: 0.335, before: 0.7 }
/** Ground that a building which was added clears of benches around it, in reference pixels. As `ROOM` in Garden.tsx. */
const CLEARED = 5
/** How near the water is to sit at it, and how far from it they sit. They cannot stand any nearer than 0.16. */
const BANK = { reach: 1.1, seat: 0.26 }
/** How far apart the points are that say which way the water is. */
const FEEL = 0.3
/** How far out the float may lie, the best first, and how much water it needs around it. */
const CASTS = [2.5, 2.2, 1.9, 1.6, 1.25, 1.05, 0.85, 0.7]
const FLOAT_ROOM = 0.1
/** How far to their right the float lies, or their head would hide it from the camera behind them. */
export const castAside = (cast: number) => Math.max(0.4, cast * 0.32)

const waterAt = (x: number, z: number) => sampleGround(...toMap(x, z)).water

/** The bench that somebody at a spot can sit down on. Not from behind, as its back is in the way. */
export function benchNear(x: number, z: number): Perch | null {
  let best: Perch | null = null
  let least = BENCH.reach
  for (const { kind, x: bx, z: bz, turn, scale } of campusPlanting().props) {
    if (kind !== 'bench') continue
    const [dx, dz] = [x - bx, z - bz]
    const away = Math.hypot(dx, dz)
    const [ahead, aside] = [Math.sin(turn), Math.cos(turn)]
    if (away >= least || dx * ahead + dz * aside < 0) continue
    if (addedPlots().some((plot) => onAddedPlot(plot, toMap(bx, bz), CLEARED))) continue
    least = away
    best = { x: bx, z: bz, facing: turn + Math.PI, seat: BENCH.seat * scale, cast: 0, exit: freeSpot(bx + ahead * BENCH.before, bz + aside * BENCH.before) }
  }
  return best
}

/** The spot at the water's edge for somebody near it. */
export function bankNear(x: number, z: number): Perch | null {
  const water = waterAt(x, z)
  if (water <= 0 || water > BANK.reach || bridgeHeight(x, z) > 0) return null
  // Downhill in the distances is where the water is.
  const [dx, dz] = [waterAt(x - FEEL, z) - waterAt(x + FEEL, z), waterAt(x, z - FEEL) - waterAt(x, z + FEEL)]
  const long = Math.hypot(dx, dz)
  if (long < 0.05) return null
  const [ox, oz] = [dx / long, dz / long]
  const go = Math.max(0, water - BANK.seat)
  const [px, pz] = [x + ox * go, z + oz * go]
  if (blocked(px, pz) || blocked((x + px) / 2, (z + pz) / 2)) return null
  // A road that runs along the water is no place to sit.
  if (sampleGround(...toMap(px, pz)).road < 0) return null
  const wet = (far: number, aside: number) => {
    const [fx, fz] = [px + ox * far - oz * aside, pz + oz * far + ox * aside]
    return waterAt(fx, fz) < -FLOAT_ROOM && bridgeHeight(fx, fz) === 0
  }
  // Nothing but water on the way there either, or the line would lie across the land.
  const open = (far: number) => CASTS.every((near) => near > far || wet(near, (castAside(far) * near) / far))
  const cast = CASTS.find(open) ?? 0
  return { x: px, z: pz, facing: Math.atan2(-ox, -oz), seat: 0, cast, exit: [px, pz] }
}

/** What can be done where the character is, and what it does. Kept for the buttons, which only change now and then. */
export type PerchState = { canSit: boolean; canFish: boolean; doing: Doing | null }

const NOTHING: PerchState = { canSit: false, canFish: false, doing: null }
let state = NOTHING
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function setPerchState(next: PerchState = NOTHING) {
  if (next.canSit === state.canSit && next.canFish === state.canFish && next.doing === state.doing) return
  state = next
  listeners.forEach((tell) => tell())
}

export const usePerchState = () => useSyncExternalStore(subscribe, () => state)
