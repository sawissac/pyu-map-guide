import type { MapPoint } from './types'

/** Kinds of party a building or a road can be dressed up for. The database keeps these names. */
export type PartyThemeId = 'birthday' | 'concert' | 'lanterns' | 'christmas' | 'market' | 'graduation'

export type PartyTheme = {
  id: PartyThemeId
  label: string
  /** What comes with it, in a few words. */
  detail: string
  /** The first one stands for it on the 2D map. */
  colors: string[]
}

export const PARTY_THEMES: PartyTheme[] = [
  { id: 'birthday', label: 'Birthday', detail: 'Balloons, cake and presents', colors: ['#e2557f', '#f2b632', '#3fa7a3', '#7d6bc9', '#f08a4b'] },
  { id: 'concert', label: 'Concert', detail: 'Stage, speakers and a crowd', colors: ['#7a4fd0', '#e0479e', '#2fa8d8', '#f0b429', '#4bc08a'] },
  { id: 'lanterns', label: 'Yi Peng', detail: 'Lanterns that rise at dusk', colors: ['#e88a1a', '#f6b84a', '#f3d08a', '#d8572a', '#f29a3c'] },
  { id: 'christmas', label: 'Christmas', detail: 'Tree, candy canes and lights', colors: ['#c33a32', '#2f8a55', '#e8b63c', '#f2ede1', '#c33a32'] },
  { id: 'market', label: 'Food fair', detail: 'Stalls, tables and warm bulbs', colors: ['#d9632b', '#2e8f86', '#e6b13a', '#b8433a', '#5f8f3e'] },
  { id: 'graduation', label: 'Graduation', detail: 'Balloon arch, caps and pennants', colors: ['#24508f', '#e3b341', '#f0ece0', '#3f78c4', '#e3b341'] },
]

export const partyTheme = (id: string | null | undefined): PartyTheme | undefined => PARTY_THEMES.find((theme) => theme.id === id)

/** Where on a road a party is. `length` is how much of the road it takes, in reference pixels, or null for all of it. */
export type RoadSpot = { road: string; at: MapPoint; length: number | null }

/** What can be chosen for `length`. */
export const PARTY_LENGTHS: { id: string; label: string; length: number | null }[] = [
  { id: 'short', label: 'Short', length: 120 },
  { id: 'medium', label: 'Medium', length: 240 },
  { id: 'whole', label: 'Whole road', length: null },
]
