import { useSyncExternalStore } from 'react'
import { TRACKS } from '../data/music'

export type MusicState = {
  /** Place of the picked track in TRACKS. */
  track: number
  /** Whether it plays, or will as soon as it is downloaded. */
  playing: boolean
  /** Whether it is being downloaded. */
  loading: boolean
  /** Whether it could not be downloaded or played. */
  failed: boolean
  /** How far into the track, in seconds. */
  time: number
  /** From 0 to 1. */
  volume: number
}

const STORE_KEY = 'campus-map-music'
/** Quiet enough to talk over. */
const FIRST_VOLUME = 0.6
/** This long before the end of a track, the next one is downloaded. */
const NEXT_AHEAD = 30
/** Past this, going back starts the same track over. */
const RESTART_AFTER = 3

const listeners = new Set<() => void>()

function read(): Pick<MusicState, 'track' | 'volume'> {
  const fresh = { track: 0, volume: FIRST_VOLUME }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
    if (typeof saved !== 'object' || saved === null) return fresh
    const { track, volume } = saved as Record<string, unknown>
    return {
      track: typeof track === 'number' && track in TRACKS ? track : fresh.track,
      volume: typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : fresh.volume,
    }
  } catch {
    // Storage can be blocked or hold something else.
    return fresh
  }
}

// Music never starts by itself, not even for somebody who left it playing.
let state: MusicState = { ...read(), playing: false, loading: false, failed: false, time: 0 }

function change(next: Partial<MusicState>) {
  const before = state
  state = { ...state, ...next }
  if (state.track !== before.track || state.volume !== before.volume) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ track: state.track, volume: state.volume }))
    } catch {
      // See read. The choice then lasts until the page closes.
    }
  }
  listeners.forEach((listener) => listener())
}

const downloads = new Map<number, Promise<string>>()

/**
 * Downloads a whole track and keeps it. The host sends files only in one piece, and Safari plays nothing from an address
 * that cannot send a part.
 */
function download(track: number): Promise<string> {
  const known = downloads.get(track)
  if (known) return known
  const started = fetch(TRACKS[track].file).then(async (answer) => {
    if (!answer.ok) throw new Error(`Track ${track} answered ${answer.status}`)
    return URL.createObjectURL(await answer.blob())
  })
  downloads.set(track, started)
  // The next try starts over.
  started.catch(() => downloads.delete(track))
  return started
}

let player: HTMLAudioElement | null = null
/** The track that is in the player. */
let loaded: number | null = null

const after = (track: number, steps: number) => (track + steps + TRACKS.length) % TRACKS.length

function getPlayer(): HTMLAudioElement {
  if (player) return player
  const made = new Audio()
  made.volume = state.volume
  made.addEventListener('timeupdate', () => {
    if (loaded !== state.track) return
    change({ time: made.currentTime })
    if (TRACKS[state.track].seconds - made.currentTime < NEXT_AHEAD) download(after(state.track, 1)).catch(() => {})
  })
  made.addEventListener('ended', () => pickTrack(after(state.track, 1)))
  // The device can pause and play too, with its own keys or when headphones come off.
  made.addEventListener('pause', () => {
    if (made.paused && !made.ended && loaded === state.track) change({ playing: false })
  })
  made.addEventListener('play', () => {
    if (!made.paused && !state.playing) change({ playing: true })
  })
  made.addEventListener('error', () => {
    // Taken out, so that the next press loads it again.
    downloads.delete(state.track)
    loaded = null
    change({ playing: false, failed: true })
  })
  player = made
  return made
}

/** Shows the track on the lock screen and to the media keys. */
function announce() {
  if (!('mediaSession' in navigator)) return
  const { title, artist } = TRACKS[state.track]
  navigator.mediaSession.metadata = new MediaMetadata({ title, artist, artwork: [{ src: '/preview.jpg', sizes: '1200x630', type: 'image/jpeg' }] })
  navigator.mediaSession.setActionHandler('play', () => void playMusic())
  navigator.mediaSession.setActionHandler('pause', pauseMusic)
  navigator.mediaSession.setActionHandler('nexttrack', nextTrack)
  navigator.mediaSession.setActionHandler('previoustrack', previousTrack)
}

/** A pause or another track calls off a start. That is no failure. */
function start(audio: HTMLAudioElement) {
  audio.play().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'NotAllowedError') change({ playing: false })
  })
}

export async function playMusic() {
  const audio = getPlayer()
  const { track } = state
  change({ playing: true, failed: false, loading: loaded !== track })
  announce()
  // Right within the press, even with nothing to play yet. Browsers then allow it to play once the track is there.
  start(audio)
  if (loaded === track) return
  let file: string
  try {
    file = await download(track)
  } catch {
    if (track !== state.track) return
    audio.pause()
    change({ playing: false, loading: false, failed: true })
    return
  }
  // Another track was picked meanwhile, or a second press got here first.
  if (track !== state.track || loaded === track) return
  loaded = track
  audio.src = file
  if (state.time > 0) audio.currentTime = state.time
  change({ loading: false })
  if (state.playing) start(audio)
}

export function pauseMusic() {
  change({ playing: false })
  player?.pause()
}

/** Changes the track. It plays on if music was playing. */
function pickTrack(track: number) {
  const { playing } = state
  if (track === loaded && player) player.currentTime = 0
  else player?.pause()
  change({ track, time: 0, failed: false, loading: false })
  if (playing) void playMusic()
}

export const nextTrack = () => pickTrack(after(state.track, 1))
export const previousTrack = () => pickTrack(state.time > RESTART_AFTER ? state.track : after(state.track, -1))

export function seekMusic(time: number) {
  if (player && loaded === state.track) player.currentTime = time
  change({ time })
}

export function setVolume(volume: number) {
  if (player) player.volume = volume
  change({ volume })
}

/** On iPhones and iPads only the buttons on the side change the volume. */
export function canSetVolume(): boolean {
  const probe = new Audio()
  probe.volume = 0.5
  return probe.volume === 0.5
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useMusic(): MusicState {
  return useSyncExternalStore(subscribe, () => state)
}
