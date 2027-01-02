import { useSyncExternalStore } from 'react'
import { opened } from './viewLink'

/*
 * The weather at the campus right now, from Open-Meteo (https://open-meteo.com, CC BY 4.0). It needs no key, and is told
 * nothing but where the campus is.
 */

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'storm'

export type Weather = {
  sky: Sky
  /** In degrees Celsius. */
  temperature: number
  /** Rain or drizzle, from 0 to 1. */
  rain: number
  /** In km/h. */
  wind: number
  day: boolean
  /** When this was asked for, in milliseconds. */
  at: number
}

/** What the weather does to the set, each from 0 to 1. On a clear, warm day all are 0. */
export type Atmosphere = {
  /** How much cloud is in front of the sun. */
  gloom: number
  rain: number
  /** The cold of a winter morning: pale light and frost. */
  cold: number
  mist: number
  /** How far the rain is blown aside, against how far it falls. */
  slant: number
}

const CAMPUS = { latitude: 18.796, longitude: 99.033 }
const SOURCE = `https://api.open-meteo.com/v1/forecast?latitude=${CAMPUS.latitude}&longitude=${CAMPUS.longitude}&current=temperature_2m,weather_code,wind_speed_10m,is_day`
/** Open-Meteo has news every quarter of an hour. */
const REFRESH = 15 * 60_000
/** Older than this, it says nothing about now. */
const STALE = 2 * 3600_000
const PATIENCE = 10_000
const STORE_KEY = 'campus-map-weather'

/** Chiang Mai has no real winter. This is what a cold morning is there, and where the cold is no longer felt. */
const COLD = { full: 15, gone: 22 }
/** Below the first it is called cold, below the second cool, and from the third on hot, in whole degrees. */
const NAMED = { cold: 18, cool: 23, hot: 33 }

/** Weather codes of the WMO, as Open-Meteo gives them, as a sky and how hard it rains. */
function readCode(code: number): { sky: Sky; rain: number } {
  if (code <= 1) return { sky: 'clear', rain: 0 }
  if (code === 2) return { sky: 'partly', rain: 0 }
  if (code === 3) return { sky: 'cloudy', rain: 0 }
  if (code <= 48) return { sky: 'fog', rain: 0 }
  if (code <= 57) return { sky: 'rain', rain: 0.4 }
  if (code >= 95) return { sky: 'storm', rain: 1 }
  // Showers and steady rain each come as light, moderate and heavy.
  if (code === 61 || code === 80) return { sky: 'rain', rain: 0.6 }
  return { sky: 'rain', rain: code === 65 || code === 82 ? 1 : 0.8 }
}

const isWeather = (value: unknown): value is Weather => {
  const w = value as Weather | null
  return typeof w === 'object' && w !== null && [w.temperature, w.rain, w.wind, w.at].every(Number.isFinite) && w.sky in GLOOM
}

const GLOOM: Record<Sky, number> = { clear: 0, partly: 0.3, cloudy: 0.8, fog: 0.55, rain: 0.9, storm: 1 }

/** Weather to look at while developing: `/?weather=rain`, or any of these names. */
const SAMPLES: Record<string, Omit<Weather, 'at'>> = {
  sunny: { sky: 'clear', temperature: 31, rain: 0, wind: 4, day: true },
  partly: { sky: 'partly', temperature: 29, rain: 0, wind: 6, day: true },
  cloudy: { sky: 'cloudy', temperature: 27, rain: 0, wind: 8, day: true },
  drizzle: { sky: 'rain', temperature: 25, rain: 0.4, wind: 5, day: true },
  rain: { sky: 'rain', temperature: 24, rain: 0.8, wind: 12, day: true },
  storm: { sky: 'storm', temperature: 24, rain: 1, wind: 28, day: true },
  fog: { sky: 'fog', temperature: 19, rain: 0, wind: 2, day: true },
  cold: { sky: 'clear', temperature: 13, rain: 0, wind: 4, day: true },
}
const sample = import.meta.env.DEV ? SAMPLES[new URLSearchParams(window.location.search).get('weather') ?? ''] : undefined

function readSaved(): Weather | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
    return isWeather(saved) && Date.now() - saved.at < STALE ? saved : null
  } catch {
    // Storage can be blocked. The map then starts out sunny.
    return null
  }
}

let weather: Weather | null = sample ? { ...sample, at: Date.now() } : readSaved()
let asked = 0
const listeners = new Set<() => void>()

function show(next: Weather | null) {
  weather = next
  listeners.forEach((listener) => listener())
}

async function refresh() {
  if (sample || document.hidden || Date.now() - asked < REFRESH) return
  asked = Date.now()
  try {
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(PATIENCE) })
    if (!response.ok) throw new Error(`The weather service answered ${response.status}.`)
    const { current } = await response.json()
    const next: unknown = {
      ...readCode(current.weather_code),
      temperature: current.temperature_2m,
      wind: current.wind_speed_10m,
      day: current.is_day === 1,
      at: asked,
    }
    if (!isWeather(next)) throw new Error('The weather service answered something else.')
    show(next)
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(next))
    } catch {
      // See readSaved.
    }
  } catch {
    // Tried again in a minute. Until then the last weather stands, unless it is too old to be true.
    asked = Date.now() - REFRESH + 60_000
    if (weather && Date.now() - weather.at > STALE) show(null)
  }
}

let timer: ReturnType<typeof setInterval> | undefined

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    void refresh()
    timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    clearInterval(timer)
    document.removeEventListener('visibilitychange', refresh)
  }
}

/** The weather at the campus, or null while it is not known. */
export const useWeather = () => useSyncExternalStore(subscribe, () => weather)

/** What the visitor wants the map to look like: the weather there is, or one of Chiang Mai's three seasons. */
export type Season = 'live' | 'winter' | 'summer' | 'rainy'

const SEASONS: Record<Exclude<Season, 'live'>, Atmosphere> = {
  winter: { gloom: 0, rain: 0, cold: 1, mist: 0.3, slant: 0 },
  summer: { gloom: 0, rain: 0, cold: 0, mist: 0, slant: 0 },
  rainy: { gloom: 0.9, rain: 0.8, cold: 0, mist: 0.32, slant: 0.2 },
}
const SEASON_KEY = 'campus-map-season'

function readSeason(): Season {
  try {
    const saved = localStorage.getItem(SEASON_KEY)
    return saved && Object.hasOwn(SEASONS, saved) ? (saved as Season) : 'live'
  } catch {
    // See readSaved. The choice then lasts until the page closes.
    return 'live'
  }
}

// A link can ask for one, for as long as the page is open.
let season = opened.season ?? readSeason()
const seasonListeners = new Set<() => void>()

export function setSeason(next: Season) {
  season = next
  try {
    localStorage.setItem(SEASON_KEY, next)
  } catch {
    // See readSeason.
  }
  seasonListeners.forEach((listener) => listener())
}

function subscribeToSeason(listener: () => void) {
  seasonListeners.add(listener)
  return () => {
    seasonListeners.delete(listener)
  }
}

export const useSeason = () => useSyncExternalStore(subscribeToSeason, () => season)

const ramp = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))

export function atmosphereOf(now: Weather | null, season: Season): Atmosphere {
  if (season !== 'live') return SEASONS[season]
  if (!now) return { gloom: 0, rain: 0, cold: 0, mist: 0, slant: 0 }
  const cold = 1 - ramp(COLD.full, COLD.gone, now.temperature)
  return {
    gloom: GLOOM[now.sky],
    rain: now.rain,
    cold,
    mist: Math.max(now.sky === 'fog' ? 1 : 0, now.rain * 0.4, cold * 0.3),
    slant: Math.min(0.45, now.wind / 60),
  }
}

export type Warmth = 'cold' | 'cool' | 'warm' | 'hot'

/** Goes by whole degrees, as the card shows them. */
export function warmthOf(temperature: number): Warmth {
  const shown = Math.round(temperature)
  if (shown < NAMED.cold) return 'cold'
  if (shown < NAMED.cool) return 'cool'
  return shown < NAMED.hot ? 'warm' : 'hot'
}

/** The weather in a word or two, such as "Cool, cloudy". */
export function describeWeather({ sky, temperature, rain, day }: Weather): string {
  const skies: Record<Sky, string> = {
    clear: day ? 'sunny' : 'clear',
    partly: 'some clouds',
    cloudy: 'cloudy',
    fog: 'foggy',
    rain: rain < 0.5 ? 'light rain' : 'rain',
    storm: 'thunderstorm',
  }
  const felt = { cold: 'Cold, ', cool: 'Cool, ', warm: '', hot: 'Hot, ' }[warmthOf(temperature)]
  const words = felt + skies[sky]
  return words[0].toUpperCase() + words.slice(1)
}
