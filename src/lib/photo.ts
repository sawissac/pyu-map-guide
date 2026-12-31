import type { RefObject } from 'react'
import { HANDHELD } from './frameRate'

/*
 * What can be set in photo mode, and what the lens and the print make of it.
 */

export type RatioId = 'full' | '1-1' | '4-5' | '2-3' | '9-16' | '3-2' | '16-9'
export type BlurMode = 'off' | 'lens' | 'miniature' | 'spot'
export type LookId = 'natural' | 'vivid' | 'golden' | 'cool' | 'cinema' | 'faded' | 'mono' | 'noir' | 'sepia'
export type PhotoSize = 'small' | 'medium' | 'large'
export type Timer = 0 | 3 | 10

export type PhotoSettings = {
  ratio: RatioId
  size: PhotoSize
  /** How much nearer the lens brings everything than the map's own. */
  zoom: number
  /** How far the camera is tipped over sideways, in degrees. */
  roll: number
  grid: boolean
  timer: Timer
  blurMode: BlurMode
  /** From 0 to 1. */
  blur: number
  /** Radius of the ground that stays sharp in a spot, in world units. */
  spot: number
  look: LookId
  /** Brightness in stops. */
  exposure: number
  /** From -1 to 1. */
  contrast: number
  saturation: number
  warmth: number
  /** From 0 to 1. */
  glow: number
  vignette: number
  grain: number
}

export const PHOTO_DEFAULTS: PhotoSettings = {
  // The one that fills most of the screen.
  ratio: window.innerHeight > window.innerWidth ? '4-5' : '3-2',
  size: 'medium',
  zoom: 1,
  roll: 0,
  grid: true,
  timer: 0,
  blurMode: 'lens',
  blur: 0.6,
  spot: 14,
  look: 'natural',
  exposure: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  glow: 0.3,
  vignette: 0,
  grain: 0,
}

/** Width over height. Null fills whatever room there is. */
export const RATIOS: { id: RatioId; label: string; ratio: number | null }[] = [
  { id: 'full', label: 'Full', ratio: null },
  { id: '1-1', label: '1:1', ratio: 1 },
  { id: '4-5', label: '4:5', ratio: 4 / 5 },
  { id: '2-3', label: '2:3', ratio: 2 / 3 },
  { id: '9-16', label: '9:16', ratio: 9 / 16 },
  { id: '3-2', label: '3:2', ratio: 3 / 2 },
  { id: '16-9', label: '16:9', ratio: 16 / 9 },
]

/** The longer side of the picture, in pixels. A phone has less memory to draw it in. */
export const LONG_SIDE: Record<PhotoSize, number> = HANDHELD ? { small: 1280, medium: 1920, large: 2560 } : { small: 1920, medium: 2880, large: 3840 }

type Look = {
  saturation: number
  contrast: number
  warmth: number
  /** How far black is lifted towards grey. */
  fade: number
  /** Colour of a picture without colours. */
  tone: [number, number, number]
  /** Added to what is dark, and to what is light. */
  shadows: [number, number, number]
  lights: [number, number, number]
}

const NATURAL: Look = { saturation: 1, contrast: 1, warmth: 0, fade: 0, tone: [1, 1, 1], shadows: [0, 0, 0], lights: [0, 0, 0] }

/** `swatch` is what stands for it on its button: from its darkest colour to its lightest. */
export const LOOKS: { id: LookId; label: string; swatch: [string, string]; look: Look }[] = [
  { id: 'natural', label: 'Natural', swatch: ['#4f7a4a', '#e9d3a4'], look: NATURAL },
  { id: 'vivid', label: 'Vivid', swatch: ['#1f8f3e', '#ffc23d'], look: { ...NATURAL, saturation: 1.38, contrast: 1.08 } },
  { id: 'golden', label: 'Golden', swatch: ['#8a4b1c', '#ffd98a'], look: { ...NATURAL, saturation: 1.08, warmth: 0.75, lights: [0.04, 0.015, -0.02] } },
  { id: 'cool', label: 'Cool', swatch: ['#1f4b66', '#cfe6ee'], look: { ...NATURAL, saturation: 0.92, warmth: -0.7 } },
  { id: 'cinema', label: 'Cinema', swatch: ['#0f4a50', '#f2a765'], look: { ...NATURAL, contrast: 1.12, shadows: [-0.045, 0.015, 0.045], lights: [0.06, 0.012, -0.045] } },
  { id: 'faded', label: 'Faded', swatch: ['#6d6a63', '#eadfce'], look: { ...NATURAL, saturation: 0.74, contrast: 0.9, warmth: 0.18, fade: 0.13 } },
  { id: 'mono', label: 'Mono', swatch: ['#2b2b2b', '#e8e8e8'], look: { ...NATURAL, saturation: 0, contrast: 1.08 } },
  { id: 'noir', label: 'Noir', swatch: ['#000000', '#ffffff'], look: { ...NATURAL, saturation: 0, contrast: 1.5 } },
  { id: 'sepia', label: 'Sepia', swatch: ['#3d2916', '#efdcb8'], look: { ...NATURAL, saturation: 0, tone: [1.09, 0.98, 0.79], fade: 0.05 } },
]

const LONGEST_STOP = 16
const WIDEST_STOP = 1.4
/** Most blur anything gets, as a share of the picture's width the blur is measured by. */
const MOST_BLUR = 0.045

/** The aperture that a strength of blur stands for. */
export const stopOf = (blur: number) => LONGEST_STOP * (WIDEST_STOP / LONGEST_STOP) ** blur

/** Blur set by hand, as shares of the width it is measured by. */
export type Blur = {
  /** For something infinitely far behind the focus. */
  lens: number
  /** Away from the ground that stays sharp. */
  zone: number
  most: number
}

/** The print of a frame, over the lens's own: its blur, its colours, and what is laid over it. */
export type Print = {
  blur: Blur | null
  /** Light let in, against what the lens lets in. */
  light: number
  look: Look
  vignette: number
  grain: number
}

export const PLAIN_PRINT: Print = { blur: null, light: 1, look: NATURAL, vignette: 0, grain: 0 }

function blurOf({ blurMode, blur }: PhotoSettings): Blur {
  if (blurMode === 'lens') return { lens: 0.18 / stopOf(blur) ** 1.3, zone: 0, most: MOST_BLUR }
  if (blurMode === 'miniature') return { lens: 0.02 + 0.16 * blur, zone: 0, most: MOST_BLUR }
  if (blurMode === 'spot') return { lens: 0, zone: MOST_BLUR * blur, most: MOST_BLUR }
  return { lens: 0, zone: 0, most: 0 }
}

export function printOf(settings: PhotoSettings): Print {
  const look = LOOKS.find(({ id }) => id === settings.look)?.look ?? NATURAL
  return {
    blur: blurOf(settings),
    light: 2 ** settings.exposure,
    look: {
      ...look,
      saturation: look.saturation * (1 + settings.saturation),
      contrast: look.contrast * (1 + settings.contrast * 0.5),
      warmth: look.warmth + settings.warmth,
    },
    vignette: settings.vignette,
    grain: settings.grain,
  }
}

/** Elements of photo mode that the scene reads or moves. */
export type PhotoNodes = {
  /** What will be in the picture. */
  frame: RefObject<HTMLDivElement | null>
  /** The mark over what is in focus. */
  focus: RefObject<HTMLDivElement | null>
}

/** What photo mode can ask of the scene. */
export type PhotoHandle = {
  /** Takes the picture in the frame. Null if it cannot be made. */
  take: (size: PhotoSize) => Promise<HTMLCanvasElement | null>
}
