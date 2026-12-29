import { IconChevronRight } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { ActivityEditor } from './components/ActivityEditor'
import { BuildingList } from './components/BuildingList'
import { Count } from './components/Count'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { Picker } from './components/Picker'
import { roomName, type Activity, type Session } from './lib/campus'
import { dateText, timeText, today } from './lib/times'
import type { Tools, TabView } from './lib/tools'
import './useActivity.css'

const NEW = 'new'

/** The Activity tab: press a building, then make an activity there or bring one in. */
export function useActivity(tools: Tools): TabView {
  const { campus, guard, show } = tools
  const [buildingId, setBuildingId] = useState<string | null>(null)
  /** The activity that is open, or `new`. `fresh` gives it a time in the building right away. */
  const [open, setOpen] = useState<{ id: string; fresh: boolean; turn: number } | null>(null)
  const building = campus.buildings.find((b) => b.id === buildingId) ?? null
  const activity = campus.activities.find((a) => a.id === open?.id) ?? null

  const now = today()
  const coming = campus.activities.flatMap((a) => a.sessions.filter((s) => s.on_date >= now).map((session) => ({ activity: a, session }))).sort((a, b) => a.session.on_date.localeCompare(b.session.on_date))
  const counts = new Map<string, number>()
  for (const { session } of coming) counts.set(session.building_id, (counts.get(session.building_id) ?? 0) + 1)

  const here = campus.activities.filter((a) => a.sessions.some((s) => s.building_id === buildingId))
  const elsewhere = campus.activities.filter((a) => !here.includes(a))
  const roomOf = (session: Session) => {
    const room = campus.rooms.find((r) => r.id === session.room_id)
    return room ? roomName(room, campus.codes) : null
  }
  const go = (id: string, fresh: boolean) => setOpen((was) => ({ id, fresh, turn: (was?.turn ?? 0) + 1 }))

  const discard = () => {
    setOpen(null)
    setBuildingId(null)
  }
  const select = (id: string) => {
    setOpen(null)
    setBuildingId(id)
    const at = campus.buildings.find((b) => b.id === id)?.at
    if (at) show([at])
  }
  const card = (a: Activity, sessions: Session[], i: number) => (
    <li key={a.id} className="use-activity__card" style={{ '--turn': i } as CSSProperties}>
      <button
        type="button"
        className={a.is_active ? 'use-activity__open' : 'use-activity__open use-activity__open--off'}
        data-testid={`activity-panel-item-${a.id}`}
        onClick={() => {
          if (!building && sessions[0]) select(sessions[0].building_id)
          go(a.id, false)
        }}
      >
        <span className="use-activity__text">
          <span className="use-activity__name">{a.name}</span>
          <span className="use-activity__when">
            {!a.is_active
              ? 'Hidden from students'
              : sessions[0]
                ? [dateText(sessions[0].on_date), timeText(sessions[0].start_time, sessions[0].end_time), roomOf(sessions[0]), sessions.length > 1 && `and ${sessions.length - 1} more`].filter(Boolean).join(' · ')
                : 'No times yet'}
          </span>
        </span>
        <IconChevronRight className="use-activity__arrow" stroke={2} aria-hidden="true" />
      </button>
    </li>
  )

  const panel = () => {
    if (building && open && (activity || open.id === NEW)) {
      return (
        <ActivityEditor
          key={open.turn}
          tools={tools}
          building={building}
          activity={activity}
          fresh={open.fresh}
          onBack={() => guard(() => setOpen(null))}
          onSaved={(id) => setOpen({ ...open, id })}
        />
      )
    }
    if (building) {
      return (
        <Panel title={building.name} note={building.codes.map((c) => c.code).join(', ') || building.detail} onBack={() => guard(discard)} testId="activity-building">
          <AddButton label="New activity here" onPress={() => go(NEW, true)} testId="activity-building-add-button" />
          {here.length === 0 ? (
            <p className="use-activity__empty" data-testid="activity-building-empty-message">
              Nothing goes on here yet.
            </p>
          ) : (
            <ul className="use-activity__rows" data-testid="activity-building-list">
              {here.map((a, i) => {
                const sessions = a.sessions.filter((s) => s.building_id === building.id)
                const next = sessions.filter((s) => s.on_date >= now)
                return card(a, next.length > 0 ? next : sessions, i)
              })}
            </ul>
          )}
          {elsewhere.length > 0 && (
            <PanelPart title="Bring one in">
              <Picker label="An activity that is there already" choices={elsewhere.map((a) => ({ id: a.id, label: a.name }))} value={null} placeholder="Choose an activity" onPick={(id) => go(id, true)} testId="activity-building-assign" />
            </PanelPart>
          )}
        </Panel>
      )
    }
    const next = campus.activities.map((a) => ({ a, sessions: a.sessions.filter((s) => s.on_date >= now) })).filter(({ sessions }) => sessions.length > 0)
    const homeless = campus.activities.filter((a) => a.sessions.length === 0)
    return (
      <Panel title="Activity" note="Press the building where it goes on." testId="activity-panel">
        {next.length > 0 && (
          <PanelPart title="Coming up" note={<Count value={next.length} />}>
            {/* Lies as a stack of cards, and spreads when pointed at. */}
            <ul className={next.length > 1 ? 'use-activity__rows use-activity__rows--stacked' : 'use-activity__rows'} data-testid="activity-panel-list">
              {next.sort((x, y) => x.sessions[0].on_date.localeCompare(y.sessions[0].on_date)).map(({ a, sessions }, i) => card(a, sessions, i))}
            </ul>
          </PanelPart>
        )}
        {homeless.length > 0 && (
          <p className="use-activity__empty">
            Not in any building yet: {homeless.map((a) => a.name).join(', ')}. Press a building to bring one in.
          </p>
        )}
        <PanelPart title="Buildings">
          <BuildingList buildings={campus.buildings} onPick={(b) => select(b.id)} noteOf={(b) => (counts.get(b.id) ? `${counts.get(b.id)} coming up` : 'Nothing coming up')} />
        </PanelPart>
      </Panel>
    )
  }

  return {
    map: { selectedIds: building ? [building.id] : [], onPressBuilding: (b) => b.id !== buildingId && guard(() => select(b.id)), counts },
    discard,
    select,
    panel: panel(),
  }
}
