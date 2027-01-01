import { useState } from 'react'
import { AnnouncementEditor } from './components/AnnouncementEditor'
import { AnnouncementTable } from './components/AnnouncementTable'
import { AddButton, Panel } from './components/Panel'
import { LoadingNote } from './components/Skeleton'
import type { Tools, TabView } from './lib/tools'
import { useStacked } from './lib/useSheet'
import './useAnnouncements.css'

const NEW = 'new'

/** The News tab: a table of all announcements in place of the map, with the form of one beside it. On a phone the form takes the place of the table. */
export function useAnnouncements(tools: Tools): TabView {
  const { campus, loading, guard } = tools
  /** Without room for both. */
  const narrow = useStacked()
  /** The announcement that is open, or `new`. Beside the table, a new one is open whenever no other is. */
  const [openId, setOpenId] = useState<string | null>(null)
  /** Counts up with every one that is opened, as its form starts anew then. */
  const [turn, setTurn] = useState(0)
  const announcement = campus.announcements.find((a) => a.id === openId) ?? null

  const go = (id: string | null) => {
    setOpenId(id)
    setTurn((n) => n + 1)
  }
  const open = (id: string) => {
    if (id !== openId) guard(() => go(id))
  }
  const table = <AnnouncementTable tools={tools} openId={openId} onOpen={open} />
  const count = campus.announcements.length

  return {
    stage: (
      <section className="use-announcements" aria-label="All announcements" data-testid="announcements-content">
        <header className="use-announcements__top">
          <div>
            <h2 className="use-announcements__title">Announcements</h2>
            <p className="use-announcements__summary">{loading ? <LoadingNote /> : count === 1 ? '1 announcement' : `${count} announcements`}</p>
          </div>
          <AddButton label="New announcement" disabled={loading || !announcement} onPress={() => guard(() => go(null))} testId="announcements-add-button" />
        </header>
        <div className="use-announcements__scroll">{table}</div>
      </section>
    ),
    map: { selectedIds: [], onPressBuilding: () => {} },
    discard: () => go(null),
    // Nothing here belongs to a building.
    select: () => {},
    panel:
      narrow && !announcement && openId !== NEW ? (
        <Panel title="Announcements" note={loading ? <LoadingNote /> : 'Everybody who opens the map sees these.'} testId="announcements-panel">
          <AddButton label="New announcement" disabled={loading} onPress={() => go(NEW)} testId="announcements-panel-add-button" />
          {table}
        </Panel>
      ) : (
        <AnnouncementEditor
          key={turn}
          tools={tools}
          announcement={announcement}
          onBack={narrow || announcement ? () => guard(() => go(null)) : undefined}
          onGone={() => go(null)}
          onSaved={setOpenId}
        />
      ),
  }
}
