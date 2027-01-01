import * as THREE from 'three'
import { bridgeHeight } from './bridges'
import { character } from './character'
import { CHIBI_FACE, CHIBI_TALL, isStep, type ChibiMove, type ChibiWho } from './chibiLooks'
import type { ChibiModels } from './chibiModel'
import type { ChibiFigure } from './chibiTroupe'
import { roadLift } from './footing'
import { inGrass } from './grass'

/*
 * What the boy or the girl people explore as does with their body: they walk, run, jump and stand as the character is
 * moved, sit or fish where they were asked to, sit down when nothing happens for a while, and in the grass lie down after that.
 */

/** How tall they are, in world units: a little taller than the guests of a party, and still lower than a door. */
export const WALKER_TALL = 0.72
/** The speed from which they run, and the least that is walking, in world units a second. */
const RUN_FROM = 1.7
const WALK_FROM = 0.12
/** They step this many times as quickly as on the model, no less and no more. The map is too large for true steps. */
const LEAST = 0.9
const MOST = 1.9
/** Seconds of standing about until they sit down, and until they lie down. */
const SIT_AFTER = 7
const LIE_AFTER = 18
/** Seconds from one move to the next, and the same to sit or lie down and get up. */
const CHANGE = 0.16
const SETTLE = 0.45
/** The part of a cheer that a jump is held in, with the arms up. */
const JUMP_AT = 0.3
/** How quickly they step up onto a road, a second. */
const STEP_UP = 14

export type Walker = { figure: ChibiFigure; /** Seconds since they last did something. */ rested: number; /** How far a road lifts them. */ lift: number }

/** Somebody in the clothes and with the hair they were modelled in. */
export const createWalker = (who: ChibiWho): Walker => ({
  figure: { look: { who, hair: 0, face: CHIBI_FACE.smile, colors: 0, extra: false }, at: new THREE.Vector3(), turn: 0, tall: WALKER_TALL, move: 'Idle', time: 0 },
  rested: 0,
  lift: 0,
})

const isLow = (move: ChibiMove) => move === 'Sit' || move === 'Fish' || move === 'Lie'

function nextMove({ figure: { move }, rested }: Walker): ChibiMove {
  const { pace, height, x, z, doing } = character
  if (doing) return doing === 'fish' ? 'Fish' : 'Sit'
  if (height > 0.01) return 'Cheer'
  // It takes a little less to keep running than to start.
  if (pace > RUN_FROM * (move === 'Run' ? 0.8 : 1)) return 'Run'
  if (pace > WALK_FROM) return 'Walk'
  if (rested > LIE_AFTER && (move === 'Lie' || inGrass(x, z, 0.2))) return 'Lie'
  return rested > SIT_AFTER ? 'Sit' : 'Idle'
}

/** Moves them on by `step` seconds, to where the character is now. Returns whether they are still changing what they do. */
export function moveWalker(walker: Walker, step: number, models: ChibiModels) {
  const { figure } = walker
  const { moves, speed } = models[figure.look.who]
  const { pace, height, paused, x, z, facing, doing, seat } = character
  const busy = doing !== null || paused || height > 0 || pace > WALK_FROM
  walker.rested = busy ? 0 : walker.rested + step

  const before = figure.move
  const next = nextMove(walker)
  if (next !== before) {
    figure.other = { move: before, time: figure.time, share: 1 }
    // From walking to running they stay in step.
    figure.time = next === 'Cheer' ? JUMP_AT : isStep(before) && isStep(next) ? (figure.time / moves[before].seconds) * moves[next].seconds : 0
    figure.move = next
  }

  const rate = (move: ChibiMove) => {
    if (move === 'Cheer') return 0
    if (move !== 'Walk' && move !== 'Run') return 1
    const natural = (speed[move] * WALKER_TALL) / CHIBI_TALL
    return THREE.MathUtils.clamp(pace / natural, LEAST, MOST)
  }
  figure.time += step * rate(figure.move)
  const { other } = figure
  if (other) {
    other.time += step * rate(other.move)
    other.share -= step / (isLow(other.move) || isLow(figure.move) ? SETTLE : CHANGE)
    if (other.share <= 0) delete figure.other
  }

  walker.lift = THREE.MathUtils.damp(walker.lift, roadLift(x, z), STEP_UP, step)
  figure.ground = bridgeHeight(x, z) + walker.lift + seat
  figure.at.set(x, figure.ground + height, z)
  // The character's angles are from the north, and the models face south.
  figure.turn = facing + Math.PI
  return Boolean(figure.other)
}
