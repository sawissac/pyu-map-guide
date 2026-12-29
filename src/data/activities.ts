import type { Hours } from '../lib/campusClock'

/** Something that goes on at a place on the campus. */
export type Activity = {
  /** One for every time it is on. */
  id: string
  name: string
  /** What sort of thing it is. */
  detail: string
  /** The room it is in, as named in buildingDetails.ts. */
  room?: string
  /** The day it is on, as 2026-12-29. */
  date?: string
  /** The hours it is on. */
  hours?: Hours
  /** The landmark in campus.ts where it happens. */
  landmarkId: string
}

/** Any landmark can have one or several. */
export const ACTIVITIES: Activity[] = [
  { id: 'it-club', name: 'IT Club', detail: 'Student club', room: 'PC101', date: '2026-12-29', hours: { from: 9, to: 12 }, landmarkId: 'pc' },
  { id: 'it-pro-2', name: 'IT Pro 2', detail: 'Student club', room: 'PC102', date: '2026-12-29', hours: { from: 9, to: 12 }, landmarkId: 'pc' },
]
