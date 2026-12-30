import birds from '../music/birds.mp3'
import bubbles from '../music/bubbles.mp3'
import calmCurrents from '../music/calm-currents.mp3'
import oceanBreeze from '../music/ocean-breeze.mp3'
import tokyoSunset from '../music/tokyo-sunset.mp3'

export type Track = {
  title: string
  artist: string
  /** Address of the file. */
  file: string
  /** Length in seconds, so that it shows before anything is downloaded. */
  seconds: number
}

const ARTIST = 'HoliznaCC0'

/** What the music player plays, in this order and then from the start again. Where it comes from is in the README. */
export const TRACKS: readonly Track[] = [
  { title: 'Calm Currents', artist: ARTIST, file: calmCurrents, seconds: 147 },
  { title: 'Ocean Breeze', artist: ARTIST, file: oceanBreeze, seconds: 197 },
  { title: 'Tokyo Sunset', artist: ARTIST, file: tokyoSunset, seconds: 138 },
  { title: 'Bubbles', artist: ARTIST, file: bubbles, seconds: 147 },
  { title: 'Birds', artist: ARTIST, file: birds, seconds: 169 },
]
