import { useSyncExternalStore } from 'react'

/*
 * Stickers on the camera's frame in photo mode. They lie flat on the picture, over all that is in it.
 */

export type Sticker = {
  id: number
  label: string
  art: string
  /** Width over height of its art. */
  shape: number
  /** Its middle, in shares of the frame from the top left. */
  x: number
  y: number
  /** Its longer side, as a share of the frame's shorter side. */
  size: number
  /** In degrees, clockwise. */
  turn: number
}

/** Smallest and largest size. */
export const STICKER_SIZE = { least: 0.05, most: 1.5 }
/** Longest text that fits on one. */
export const LONGEST_WORDS = 32

type Sheet = {
  /** From the lowest to the one on top. */
  stickers: readonly Sticker[]
  chosenId: number | null
}

let sheet: Sheet = { stickers: [], chosenId: null }
let lastId = 0
const listeners = new Set<() => void>()

function set(next: Partial<Sheet>) {
  sheet = { ...sheet, ...next }
  listeners.forEach((tell) => tell())
}

function subscribe(tell: () => void) {
  listeners.add(tell)
  return () => {
    listeners.delete(tell)
  }
}

const getSheet = () => sheet
export const useStickers = () => useSyncExternalStore(subscribe, getSheet)

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))

export const chooseSticker = (chosenId: number | null) => set({ chosenId })

/** Sticks one more on, somewhere around the middle and a little askew, and chooses it. */
export function addSticker({ label, art, shape = 1, size = 0.28 }: Pick<Sticker, 'label' | 'art'> & Partial<Pick<Sticker, 'shape' | 'size'>>) {
  lastId += 1
  const off = () => (Math.random() - 0.5) * 0.6
  const sticker = { id: lastId, label, art, shape, size, x: 0.5 + off(), y: 0.5 + off(), turn: Math.round((Math.random() - 0.5) * 24) }
  set({ stickers: [...sheet.stickers, sticker], chosenId: lastId })
}

/** Its middle never leaves the frame, or it could not be got back. */
export const changeSticker = (id: number, change: Partial<Pick<Sticker, 'x' | 'y' | 'size' | 'turn'>>) =>
  set({
    stickers: sheet.stickers.map((sticker) => {
      if (sticker.id !== id) return sticker
      const { x, y, size, turn } = { ...sticker, ...change }
      return {
        ...sticker,
        x: clamp(x, 0, 1),
        y: clamp(y, 0, 1),
        size: clamp(size, STICKER_SIZE.least, STICKER_SIZE.most),
        // From -180 to 180.
        turn: ((((turn + 180) % 360) + 360) % 360) - 180,
      }
    }),
  })

/** Lays it over all the others. */
export function raiseSticker(id: number) {
  const own = sheet.stickers.find((sticker) => sticker.id === id)
  if (own) set({ stickers: [...sheet.stickers.filter((sticker) => sticker !== own), own] })
}

export const removeSticker = (id: number) => set({ stickers: sheet.stickers.filter((sticker) => sticker.id !== id), chosenId: null })
export const removeAllStickers = () => set({ stickers: [], chosenId: null })

const WORDS = { font: '900 92px "Zen Maru Gothic", "Anuphan Variable", system-ui, sans-serif', height: 176, side: 56, edge: 14, paper: '#ffffff', fill: '#097aba' }

/** Words on a rounded label. Null if they cannot be drawn. */
export async function wordsArt(words: string): Promise<Pick<Sticker, 'art' | 'shape' | 'label'> | null> {
  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')
  if (!pen) return null
  await document.fonts.load(WORDS.font, words)
  pen.font = WORDS.font
  canvas.width = Math.ceil(pen.measureText(words).width) + 2 * WORDS.side
  canvas.height = WORDS.height
  pen.fillStyle = WORDS.paper
  pen.beginPath()
  pen.roundRect(0, 0, canvas.width, canvas.height, WORDS.height / 2)
  pen.fill()
  pen.fillStyle = WORDS.fill
  pen.beginPath()
  pen.roundRect(WORDS.edge, WORDS.edge, canvas.width - 2 * WORDS.edge, canvas.height - 2 * WORDS.edge, WORDS.height / 2)
  pen.fill()
  pen.fillStyle = WORDS.paper
  // Setting the size of a canvas forgets the font.
  pen.font = WORDS.font
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(words, canvas.width / 2, canvas.height / 2 + 4)
  return { label: words, art: canvas.toDataURL(), shape: canvas.width / canvas.height }
}

/** Puts the stickers on a picture of the frame, where they are on the screen. */
export async function stampStickers(picture: HTMLCanvasElement): Promise<void> {
  const { stickers } = sheet
  const pen = picture.getContext('2d')
  if (!pen || !stickers.length) return
  const images = await Promise.all(
    stickers.map(async ({ art }) => {
      const image = new Image()
      image.src = art
      await image.decode()
      return image
    }),
  )
  const unit = Math.min(picture.width, picture.height)
  stickers.forEach(({ x, y, size, turn, shape }, i) => {
    const width = size * unit * Math.min(1, shape)
    const height = size * unit * Math.min(1, 1 / shape)
    pen.save()
    pen.translate(x * picture.width, y * picture.height)
    pen.rotate((turn * Math.PI) / 180)
    pen.drawImage(images[i], -width / 2, -height / 2, width, height)
    pen.restore()
  })
}
