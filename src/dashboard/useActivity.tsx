import { IconChevronRight } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { ActivityEditor } from './components/ActivityEditor'
import { BuildingList } from './components/BuildingList'
import { Count } from './components/Count'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { Picker } from './components/Picker'
import { Switch } from './components/Switch'
import { roomName, type Activity, type Session } from './lib/campus'
import { timeText, today } from './lib/times'
import type { Tools, TabView } from './lib/tools'
import { useShowing } from './lib/useShowing'
import './useActivity.css'

const NEW = 'new'

/** The Activity tab: press a building, then make an activity there or bring one in. */
export function useActivity(tools: Tools): TabView {
  const { campus, guard, show } = tools
  const [buildingId, setBuildingId] = useState<string | null>(null)
  /** The activity that is open, or `new`. `fresh` gives it a time in the building right away. */
  const [open, setOpen] = useState<{ id: string; fresh: boolean; turn: number } | null>(null)
  const showing = useShowing('activities', tools)
  const building = campus.buildings.find((b) => b.id === buildingId) ?? null
  const activity = campus.activities.find((a) => a.id === open?.id) ?? null

  const now = today()
  /** How many activities each building has, whatever their dates. */
  const counts = new Map<string, number>()
  for (const a of campus.activities) for (const id of new Set(a.sessions.map((s) => s.building_id))) counts.set(id, (counts.get(id) ?? 0) + 1)
  /** The times still to come, or all of them once it is over. */
  const timesOf = (sessions: Session[]) => {
    const next = sessions.filter((s) => s.on_date >= now)
    return next.length > 0 ? next : sessions
  }

  const here = campus.activities.filter((a) => a.sessions.some((s) => s.building_id === buildingId))
  const elsewhere = campus.activities.filter((a) => !here.includes(a) && !showing.isBusy(a))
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
        disabled={showing.isBusy(a)}
        className={showing.isOn(a) ? 'use-activity__open' : 'use-activity__open use-activity__open--off'}
        data-testid={`activity-panel-item-${a.id}`}
        onClick={() => {
          if (!building && sessions[0]) select(sessions[0].building_id)
          go(a.id, false)
        }}
      >
        <span className="use-activity__text">
          <span className="use-activity__name">{a.name}</span>
          <span className="use-activity__when">
            {!showing.isOn(a)
              ? 'Hidden from students'
              : sessions[0]
                ? [timeText(sessions[0].start_time, sessions[0].end_time), roomOf(sessions[0]), sessions.length > 1 && `${sessions.length} times`].filter(Boolean).join(' · ')
                : 'No times yet'}
          </span>
        </span>
        <IconChevronRight className="use-activity__arrow" stroke={2} aria-hidden="true" />
      </button>
      <Switch label={`Show ${a.name} to students`} on={showing.isOn(a)} busy={showing.isBusy(a)} onChange={(on) => void showing.turn(a, on, a.name)} data-testid={`activity-panel-shown-switch-${a.id}`} />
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
              {here.map((a, i) => card(a, timesOf(a.sessions.filter((s) => s.building_id === building.id)), i))}
            </ul>
          )}
          {elsewhere.length > 0 && (
            <PanelPart title="Bring one in">
              <Picker label="An activity that is there already" choices={elsewhere.map((a) => ({ id: a.id, label: a.name }))} value={null} placeholder="Choose an activity" search="Name of the activity" onPick={(id) => go(id, true)} testId="activity-building-assign" />
            </PanelPart>
          )}
        </Panel>
      )
    }
    const placed = campus.activities.filter((a) => a.sessions.length > 0).sort((a, b) => a.name.localeCompare(b.name))
    const homeless = campus.activities.filter((a) => a.sessions.length === 0)
    return (
      <Panel title="Activity" note="Press the building where it goes on." testId="activity-panel">
        {placed.length > 0 && (
          <PanelPart title="Activities" note={<Count value={placed.length} />}>
            <ul className="use-activity__rows" data-testid="activity-panel-list">
              {placed.map((a, i) => card(a, timesOf(a.sessions), i))}
            </ul>
          </PanelPart>
        )}
        {homeless.length > 0 && (
          <p className="use-activity__empty">
            Not in any building yet: {homeless.map((a) => a.name).join(', ')}. Press a building to bring one in.
          </p>
        )}
        <PanelPart title="Buildings">
          <BuildingList buildings={campus.buildings} onPick={(b) => select(b.id)} noteOf={(b) => (counts.get(b.id) === 1 ? '1 activity' : counts.get(b.id) ? `${counts.get(b.id)} activities` : 'No activities')} />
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
