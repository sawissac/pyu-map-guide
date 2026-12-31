import * as THREE from 'three'
import type { PartyThemeId } from '../data/parties'
import { CHIBI_FACE, CHIBI_HAIR, CHIBI_LOOKS, CHIBI_TALL, type ChibiLook, type ChibiMove } from './chibiLooks'
import type { ChibiModels } from './chibiModel'
import type { ChibiFigure } from './chibiTroupe'
import { roadLift } from './footing'

/*
 * The boys and girls at a party: who they are, and what they do there. Everybody gets a hairstyle, a face and colours at
 * random, but the same ones each time the same party is laid out. Where they are at any time follows from the time alone.
 */

type Point = [x: number, y: number, z: number]

/** A way that leads back to where it starts, as points at even distances. */
export type Lap = { points: Point[]; long: number }

type Somebody = { look: ChibiLook; tall: number; /** Seconds that they are ahead of the others. */ ahead: number }
export type Guest = Somebody & ({ at: Point; turn: number; move: ChibiMove; /** Does not step aside for anybody. */ stays: boolean } | { lap: Lap; /** How far along it they start. */ from: number; move: 'Walk' | 'Run' })

/** How high they are, give or take, and how much. A door is just under 1 high. */
const TALL = 0.62
const TALLER = 0.05
/** How much quicker than on the model they step, as they are small and the way is long. */
const HURRY = { Walk: 1.5, Run: 1.35 }
/** Between two points of a lap. */
const STEP = 0.12

/** What those who stand about do, out of ten, and the share of all who walk or run around. */
type Mood = { idle: number; dance: number; cheer: number; walking: number; /** Groups that sit in the grass. */ resting: number }
export const MOODS: Record<PartyThemeId, Mood> = {
  birthday: { idle: 3, dance: 4, cheer: 3, walking: 0.28, resting: 2 },
  concert: { idle: 1, dance: 6, cheer: 3, walking: 0.16, resting: 2 },
  lanterns: { idle: 8, dance: 1, cheer: 1, walking: 0.36, resting: 4 },
  christmas: { idle: 5, dance: 2, cheer: 3, walking: 0.32, resting: 1 },
  market: { idle: 8, dance: 1, cheer: 1, walking: 0.5, resting: 3 },
  graduation: { idle: 4, dance: 1, cheer: 5, walking: 0.24, resting: 2 },
}

const pick = <T,>(random: () => number, list: T[]) => list[Math.floor(random() * list.length)]

/** Somebody new. `turnOf` makes boys and girls about as many. */
function somebody(random: () => number, move: ChibiMove): Somebody {
  const { laugh, smile, sleepy, surprised } = CHIBI_FACE
  const faces = move === 'Lie' ? [sleepy, sleepy, smile] : move === 'Dance' || move === 'Cheer' ? [laugh, laugh, smile, surprised] : [laugh, smile, smile, laugh, sleepy]
  return {
    look: {
      who: random() < 0.5 ? 'boy' : 'girl',
      hair: Math.floor(random() * CHIBI_HAIR),
      face: pick(random, faces),
      colors: Math.floor(random() * CHIBI_LOOKS),
      extra: random() < 0.5,
    },
    tall: TALL + (random() * 2 - 1) * TALLER,
    ahead: random() * 60,
  }
}

export function standing(random: () => number, at: Point, turn: number, move: ChibiMove, stays = false): Guest {
  return { ...somebody(random, move), at, turn, move, stays }
}

export function moodMove(random: () => number, { idle, dance, cheer }: Mood): ChibiMove {
  const at = random() * (idle + dance + cheer)
  return at < idle ? 'Idle' : at < idle + dance ? 'Dance' : 'Cheer'
}

/** Makes a lap from its corners, or null if it is too short to walk. */
export function lapOf(corners: Point[]): Lap | null {
  const ends = [0]
  const all = [...corners, corners[0]]
  for (let i = 1; i < all.length; i++) ends.push(ends[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][2] - all[i - 1][2]))
  const long = ends[ends.length - 1]
  if (long < 1.5) return null
  const count = Math.round(long / STEP)
  let i = 1
  const points = Array.from({ length: count }, (_, k): Point => {
    const s = (k / count) * long
    while (i < ends.length - 1 && ends[i] < s) i++
    const t = (s - ends[i - 1]) / (ends[i] - ends[i - 1] || 1)
    const [a, b] = [all[i - 1], all[i]]
    const [x, z] = [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]
    return [x, a[1] + (b[1] - a[1]) * t + roadLift(x, z), z]
  })
  return { points, long }
}

/** Some of them on their way around a lap, one behind the other or in pairs, all as fast as each other. */
export function walkers(random: () => number, lap: Lap, count: number, move: 'Walk' | 'Run'): Guest[] {
  const most = Math.floor(lap.long / 0.62)
  const many = Math.min(count, most)
  const gap = lap.long / Math.max(1, many)
  const first = random() * lap.long
  return Array.from({ length: many }, (_, i) => ({ ...somebody(random, move), tall: TALL, lap, from: first + (i + (random() - 0.5) * Math.min(0.6, 1 - 0.5 / gap)) * gap, move }))
}

/** Where on a lap one is, and which way it goes there. Corners are cut a little, so that nobody turns on the spot. */
function place({ points, long }: Lap, s: number, figure: ChibiFigure) {
  const count = points.length
  const k = (((s / long) % 1) + 1) * count
  const i = Math.floor(k)
  const [a, b] = [points[i % count], points[(i + 1) % count]]
  figure.at.set(a[0] + (b[0] - a[0]) * (k - i), a[1] + (b[1] - a[1]) * (k - i), a[2] + (b[2] - a[2]) * (k - i))
  const [back, front] = [points[(i - 1 + count) % count], points[(i + 2) % count]]
  figure.turn = Math.atan2(front[0] - back[0], front[2] - back[2])
}

/** How to draw a guest. Those who would walk stand still instead where nothing moves by itself. */
export function figureOf(guest: Guest, still: boolean): ChibiFigure {
  const { look, tall, ahead } = guest
  if (!('lap' in guest)) return { look, tall, at: new THREE.Vector3(...guest.at), turn: guest.turn, move: guest.move, time: ahead }
  const figure: ChibiFigure = { look, tall, at: new THREE.Vector3(), turn: 0, move: still ? 'Idle' : guest.move, time: ahead }
  place(guest.lap, guest.from, figure)
  return figure
}

/** Moves a guest on to a time, in seconds. */
export function moveGuest(guest: Guest, figure: ChibiFigure, time: number, models: ChibiModels) {
  if (!('lap' in guest)) {
    figure.time = time + guest.ahead
    return
  }
  const { move, lap, from, look, ahead, tall } = guest
  figure.time = (time + ahead) * HURRY[move]
  // At one pace for everybody on the lap, or the quicker ones would run into the others.
  place(lap, from + time * HURRY[move] * Math.min(models.boy.speed[move], models.girl.speed[move]) * (TALL / CHIBI_TALL), figure)
  figure.time *= Math.min(models.boy.speed[move], models.girl.speed[move]) / models[look.who].speed[move] / (tall / TALL)
}
