import type { ReactNode } from 'react'
import type { MapPoint } from '../../data/types'
import type { CampusMapProps } from '../components/CampusMap'
import type { Campus } from './campus'
import type { Phase, Removal } from './useRemoval'

export type TabId = 'buildings' | 'custom' | 'routes' | 'activity' | 'courses' | 'announcements' | 'party' | 'links'

/** What the page lends each tab. */
export type Tools = {
  /** Without what is being deleted. Empty until it has loaded. */
  campus: Campus
  /** Whether the campus is still on its way. */
  loading: boolean
  /** Reads everything again, after a change. */
  reload: () => Promise<Campus>
  /** Goes on right away, or asks first when something is not saved yet. */
  guard: (go: () => void) => void
  onDirty: (dirty: boolean) => void
  say: (text: string) => void
  /** Deletes something. It leaves the screen at once, and can be undone for a few seconds. */
  remove: (removal: Removal) => void
  /** Whether a row is on its way out or back in. */
  phaseOf: (id: string) => Phase | null
  show: (points: MapPoint[]) => void
  open: (tab: TabId, buildingId: string) => void
  /** Lists every code there is in the sidebar. What is open there stays as it is, and is back after. */
  seeCodes: () => void
}

/** A tab: what it puts on the map, and beside it. */
export type TabView = {
  map: Omit<CampusMapProps, 'buildings'>
  panel: ReactNode
  /** Takes the place of the map, beside the panel. On a phone there is only the panel, which then has all of it. */
  stage?: ReactNode
  /** Whether the next thing to do is on the map. On a phone the panel then makes way. */
  needsMap?: boolean
  /** Drops whatever is not saved. */
  discard: () => void
  select: (buildingId: string) => void
}
