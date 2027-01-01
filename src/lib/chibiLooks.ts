/*
 * What the boy and the girl in 3D can look like, and what they can do. Without the models themselves, so that the page can
 * ask about it before the 3D map is there.
 */

export type ChibiWho = 'boy' | 'girl'
export type ChibiMove = 'Idle' | 'Walk' | 'Run' | 'Sit' | 'Fish' | 'Lie' | 'Tummy' | 'Dance' | 'Cheer'

/** What one looks like. The numbers pick from the lists in the model, and `colors` from `CHIBI_LOOKS` sets of colours. */
export type ChibiLook = {
  who: ChibiWho
  hair: number
  face: number
  colors: number
  /** Whether the boy wears his glasses, or the girl her bow. */
  extra: boolean
}

/** How high they are in their own units. */
export const CHIBI_TALL = 15
/** How many sets of colours there are for each. The first is the one they were modelled in. */
export const CHIBI_LOOKS = 48
/** Their faces, as in the file. */
export const CHIBI_FACE = { laugh: 0, smile: 1, sleepy: 2, surprised: 3 }

/** The hairstyles that each of them has, as in the file. */
export const HAIRSTYLES: Record<ChibiWho, string[]> = { boy: ['Messy', 'Parted', 'Fluffy'], girl: ['Wavy', 'Bob', 'Pigtails'] }
export const CHIBI_HAIR = 3
export const FACES: { id: keyof typeof CHIBI_FACE; label: string }[] = [
  { id: 'smile', label: 'Smile' },
  { id: 'laugh', label: 'Laugh' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'surprised', label: 'Surprised' },
]
export const EXTRAS: Record<ChibiWho, string> = { boy: 'Glasses', girl: 'Bow' }

/** What they can do. `moment` is where in it, from 0 to 1, a picture shows it best. */
export const MOVES: { id: ChibiMove; label: string; moment: number }[] = [
  { id: 'Idle', label: 'Stand', moment: 0.1 },
  { id: 'Walk', label: 'Walk', moment: 0.02 },
  { id: 'Run', label: 'Run', moment: 0.05 },
  { id: 'Dance', label: 'Dance', moment: 0.2 },
  { id: 'Cheer', label: 'Cheer', moment: 0.4 },
  { id: 'Sit', label: 'Sit', moment: 0.2 },
  { id: 'Lie', label: 'Lie', moment: 0.2 },
  { id: 'Tummy', label: 'Tummy', moment: 0.3 },
]

/** Whether it takes them somewhere. On the spot it looks best held still. */
export const isStep = (move: ChibiMove) => move === 'Walk' || move === 'Run'
export const momentOf = (move: ChibiMove) => MOVES.find(({ id }) => id === move)?.moment ?? 0

const upTo = (count: number) => Math.floor(Math.random() * count)

/** A hairstyle, a face and colours by chance. */
export const randomVariant = (): Omit<ChibiLook, 'who'> => ({
  hair: upTo(CHIBI_HAIR),
  face: CHIBI_FACE[FACES[upTo(FACES.length)].id],
  colors: upTo(CHIBI_LOOKS),
  extra: Math.random() < 0.4,
})
