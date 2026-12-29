import type { ReactNode } from 'react'
import type { MapPoint } from '../../data/types'
import type { CampusMapProps } from '../components/CampusMap'
import type { Campus } from './campus'

export type TabId = 'buildings' | 'custom' | 'routes' | 'activity'

/** What the page lends each tab. */
export type Tools = {
  campus: Campus
  /** Reads everything again, after a change. */
  reload: () => Promise<Campus>
  /** Goes on right away, or asks first when something is not saved yet. */
  guard: (go: () => void) => void
  onDirty: (dirty: boolean) => void
  say: (text: string) => void
  show: (points: MapPoint[]) => void
  open: (tab: TabId, buildingId: string) => void
}

/** A tab: what it puts on the map, and beside it. */
export type TabView = {
  map: Omit<CampusMapProps, 'buildings'>
  panel: ReactNode
  /** Whether the next thing to do is on the map. On a phone the panel then makes way. */
  needsMap?: boolean
  /** Drops whatever is not saved. */
  discard: () => void
  select: (buildingId: string) => void
}
