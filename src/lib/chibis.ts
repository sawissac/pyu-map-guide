import { useSyncExternalStore } from 'react'
import { CHIBI_FACE, isStep, momentOf, type ChibiLook, type ChibiMove } from './chibiLooks'

/*
 * Chibi characters that photo mode puts on the map. Kept when it is left, for the next picture.
 */

export type PoseId = 'wave' | 'peace' | 'wai' | 'heart' | 'point' | 'cheer' | 'walk' | 'sit' | 'selfie' | 'map' | 'think' | 'graduate'

export type WhoId = 'boy' | 'girl'

const FILES = import.meta.glob<string>('../chibi/*/*.webp', { eager: true, query: '?url', import: 'default' })

/** Everyone there is, each in every pose. */
export const WHO: { id: WhoId; label: string }[] = [
  { id: 'boy', label: 'Boy' },
  { id: 'girl', label: 'Girl' },
]

export function artOf(who: WhoId, pose: PoseId): string {
  const art = FILES[`../chibi/${who}/${pose}.webp`]
  if (!art) throw new Error(`No picture of the ${who} in the pose ${pose}`)
  return art
}

export const POSES: { id: PoseId; label: string }[] = (
  [
    ['wave', 'Wave'],
    ['peace', 'Peace'],
    ['wai', 'Wai'],
    ['heart', 'Heart'],
    ['point', 'Point'],
    ['cheer', 'Cheer'],
    ['walk', 'Walk'],
    ['sit', 'Sit'],
    ['selfie', 'Selfie'],
    ['map', 'Map'],
    ['think', 'Think'],
    ['graduate', 'Graduate'],
  ] as const
).map(([id, label]) => ({ id, label }))

/** How tall one is at size 1, in world units. A door is just under 1 high, and a floor of a building 1.12. */
export const CHIBI_HEIGHT = 0.75

/** One in 3D: what sets it apart, and what it does. */
export type Solid = Omit<ChibiLook, 'who'> & {
  move: ChibiMove
  /** Where in its move it holds still, from 0 to 1. Null while it moves. */
  moment: number | null
  /** Which way it faced when it was put down, which is towards the camera, in radians from the south turning to its left. */
  front: number
  /** How far it was turned since, in degrees. */
  turn: number
}

/** As they were modelled, for the first one. */
export const FIRST_SOLID: Solid = { hair: 0, face: CHIBI_FACE.smile, colors: 0, extra: false, move: 'Idle', moment: null, front: 0, turn: 0 }

/** The same one doing something else. It goes on holding still, or moving. */
export function withMove(solid: Solid, move: ChibiMove): Solid {
  const held = solid.moment !== null && !isStep(solid.move)
  return { ...solid, move, moment: held || isStep(move) ? momentOf(move) : null }
}

export type Chibi = {
  id: number
  who: WhoId
  /** What it is like in 3D, or null for one that is a drawing. Those have a pose, and can be flipped. */
  solid: Solid | null
  pose: PoseId
  /** Where its feet are, in world units. */
  at: readonly [x: number, y: number, z: number]
  /** Times its natural height. */
  size: number
  flipped: boolean
}

/** One in 3D. */
export type SolidChibi = Chibi & { solid: Solid }
export const isSolid = (chibi: Chibi): chibi is SolidChibi => chibi.solid !== null

/** What one is like, wherever it stands. */
export type ChibiLike = Pick<Chibi, 'who' | 'solid' | 'pose' | 'flipped' | 'size'>

type Cast = {
  chibis: readonly Chibi[]
  chosenId: number | null
  /** The one that goes where the map is tapped next. None is chosen meanwhile. */
  picked: ChibiLike | null
  /** The one the camera has gone up to, as it was then: it can be dragged about without the camera running after it. */
  closeUp: Chibi | null
}

let cast: Cast = { chibis: [], chosenId: null, picked: null, closeUp: null }
let lastId = 0
const listeners = new Set<() => void>()

function set(next: Partial<Cast>) {
  cast = { ...cast, ...next }
  listeners.forEach((tell) => tell())
}

function subscribe(tell: () => void) {
  listeners.add(tell)
  return () => {
    listeners.delete(tell)
  }
}

export const getCast = () => cast
export const useCast = () => useSyncExternalStore(subscribe, getCast)
export const useCloseUp = () => useSyncExternalStore(subscribe, () => cast.closeUp)

/** Whether one waits for a spot, one is chosen, or neither. */
export const useChibiStep = () => useSyncExternalStore(subscribe, () => (cast.picked ? 'picked' : cast.chosenId === null ? 'none' : 'chosen'))

export const chooseChibi = (chosenId: number | null) => set({ chosenId, picked: null })

/** Has one wait for a spot on the map, or with null puts it away. */
export const pickChibi = (picked: ChibiLike | null) => set({ picked, chosenId: null })

/** Puts one more on the map, and chooses it. */
export function addChibi(chibi: Omit<Chibi, 'id'>) {
  lastId += 1
  set({ chibis: [...cast.chibis, { ...chibi, id: lastId }], chosenId: lastId, picked: null })
}

export const changeChibi = (id: number, change: Partial<Omit<Chibi, 'id'>>) =>
  set({ chibis: cast.chibis.map((chibi) => (chibi.id === id ? { ...chibi, ...change } : chibi)) })

/** Most of them at once. Each is drawn by itself, and casts a shadow. */
export const MOST_CHIBIS = 150

/** Adds several and leaves the choice as it is, up to as many as there may be. */
export function addChibis(more: readonly Omit<Chibi, 'id'>[]) {
  const room = Math.max(0, MOST_CHIBIS - cast.chibis.length)
  set({ chibis: [...cast.chibis, ...more.slice(0, room).map((chibi) => ({ ...chibi, id: ++lastId }))] })
}

export const removeAllChibis = () => set({ chibis: [], chosenId: null, closeUp: null })

export const removeChibi = (id: number) =>
  set({ chibis: cast.chibis.filter((chibi) => chibi.id !== id), chosenId: null, closeUp: cast.closeUp?.id === id ? null : cast.closeUp })

/** Takes the camera up to one, or with null back to where it was. */
export const closeUpOn = (id: number | null) => set({ closeUp: cast.chibis.find((chibi) => chibi.id === id) ?? null })

/** Where the page and the scene meet. */
export const chibiStage: {
  /** The mark round the chosen one, which the scene moves. Only there while chibis are being placed. */
  mark: HTMLElement | null
  /** Whether one can be put at a spot on the page, in CSS pixels: it is in the frame, and nothing lies over the map there. */
  canStand: ((x: number, y: number) => boolean) | null
  /** Puts one at a spot on the page, or with null in the middle of the frame. Null while there is no scene. */
  put: ((like: ChibiLike, at: { x: number; y: number } | null) => void) | null
  /** Adds so many around the chosen one, boys and girls, each with a look and a pose of their own. Null while there is no scene. */
  addGroup: ((count: number) => void) | null
  /** Which way the camera is, as for `Solid.front`. Null while there is no scene. */
  facing: (() => number) | null
  /** Where a 3D one is in its move, from 0 to 1. Null while there is no scene. */
  momentOf: ((id: number) => number | null) | null
  /** A tap on a spot on the canvas, in CSS pixels: the picked one goes there, or else the chosen one. False if there is neither. */
  tap: ((x: number, y: number) => boolean) | null
} = { mark: null, canStand: null, put: null, addGroup: null, facing: null, momentOf: null, tap: null }
