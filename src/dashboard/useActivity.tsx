import { IconChevronRight } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { ActivityEditor } from './components/ActivityEditor'
import { BuildingList } from './components/BuildingList'
import { Count } from './components/Count'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { Picker } from './components/Picker'
import { Row } from './components/Row'
import { Awaited, LoadingNote } from './components/Skeleton'
import { Switch } from './components/Switch'
import { roomName, type Activity, type Building, type Session } from './lib/campus'
import { timeText, today } from './lib/times'
import type { Tools, TabView } from './lib/tools'
import { useShowing } from './lib/useShowing'
import './useActivity.css'

const NEW = 'new'

/** The Activity tab: add an activity, then assign it to the one building it goes on in. */
export function useActivity(tools: Tools): TabView {
  const { campus, loading, guard, say, show, phaseOf } = tools
  const [buildingId, setBuildingId] = useState<string | null>(null)
  /** The activity that is open, or `new`. With `start` it is assigned to that building right away. */
  const [open, setOpen] = useState<{ id: string; start: Building | null; turn: number } | null>(null)
  /** The building pressed for the open activity, and the one it is in. */
  const [pressed, setPressed] = useState<{ building: Building } | null>(null)
  const [placeId, setPlaceId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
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
  const go = (id: string, start: Building | null = null) => {
    setPressed(null)
    setOpen((was) => ({ id, start, turn: (was?.turn ?? 0) + 1 }))
  }
  /** The building an activity goes on in. */
  const placeOf = (a: Activity) => campus.buildings.find((b) => b.id === a.sessions[0]?.building_id)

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
    <Row key={a.id} phase={phaseOf(a.id)} className="use-activity__card" style={{ '--turn': i } as CSSProperties}>
      <button
        type="button"
        disabled={showing.isBusy(a)}
        className={showing.isOn(a) ? 'use-activity__open' : 'use-activity__open use-activity__open--off'}
        data-testid={`activity-panel-item-${a.id}`}
        onClick={() => {
          go(a.id)
          const at = placeOf(a)?.at
          if (at) show([at])
        }}
      >
        <span className="use-activity__text">
          <span className="use-activity__name">{a.name}</span>
          <span className="use-activity__when">
            {!showing.isOn(a)
              ? 'Hidden from students'
              : sessions[0]
                ? [!building && placeOf(a)?.name, timeText(sessions[0].start_time, sessions[0].end_time), roomOf(sessions[0]), sessions.length > 1 && `${sessions.length} times`].filter(Boolean).join(' · ')
                : 'Not on the map yet'}
          </span>
        </span>
        <IconChevronRight className="use-activity__arrow" stroke={2} aria-hidden="true" />
      </button>
      <Switch label={`Show ${a.name} to students`} on={showing.isOn(a)} busy={showing.isBusy(a)} onChange={(on) => void showing.turn(a, on, a.name)} data-testid={`activity-panel-shown-switch-${a.id}`} />
    </Row>
  )

  const panel = () => {
    if (open && (activity || open.id === NEW)) {
      return (
        <ActivityEditor
          key={open.turn}
          tools={tools}
          activity={activity}
          start={open.start}
          pressed={pressed}
          onPlace={setPlaceId}
          onBack={() => guard(() => setOpen(null))}
          onSaved={(id) => setOpen({ ...open, id })}
        />
      )
    }
    if (building) {
      return (
        <Panel title={building.name} note={building.codes.map((c) => c.code).join(', ') || building.detail} onBack={() => guard(discard)} testId="activity-building">
          {elsewhere.length > 0 && (
            <Picker label="Assign an activity" choices={elsewhere.map((a) => ({ id: a.id, label: a.name, note: placeOf(a) ? `Moves here from ${placeOf(a)?.name}` : 'Not on the map yet' }))} value={null} placeholder="Choose an activity" search="Name of the activity" onPick={(id) => go(id, building)} testId="activity-building-assign" />
          )}
          {here.length === 0 ? (
            <p className="use-activity__empty" data-testid="activity-building-empty-message">
              Nothing goes on here yet.{elsewhere.length === 0 && ' Go back and add an activity first.'}
            </p>
          ) : (
            <ul className="use-activity__rows" data-testid="activity-building-list">
              {here.map((a, i) => card(a, timesOf(a.sessions.filter((s) => s.building_id === building.id)), i))}
            </ul>
          )}
        </Panel>
      )
    }
    // Those that still need a building come first.
    const listed = campus.activities.toSorted((a, b) => Number(a.sessions.length > 0) - Number(b.sessions.length > 0) || a.name.localeCompare(b.name))
    return (
      <Panel title="Activity" note={loading ? <LoadingNote /> : 'Add an activity, then assign it to a building.'} testId="activity-panel">
        <AddButton label="New activity" disabled={loading} onPress={() => go(NEW)} testId="activity-panel-add-button" />
        {(loading || listed.length > 0) && (
          <PanelPart title="Activities" note={loading ? undefined : <Count value={listed.length} />}>
            <Awaited waiting={loading} kind="card" count={3}>
              <ul className="use-activity__rows" data-testid="activity-panel-list">
                {listed.map((a, i) => card(a, timesOf(a.sessions), i))}
              </ul>
            </Awaited>
          </PanelPart>
        )}
        <PanelPart title="Buildings">
          <BuildingList tools={tools} buildings={campus.buildings} query={query} onQuery={setQuery} onPick={(b) => select(b.id)} noteOf={(b) => (counts.get(b.id) === 1 ? '1 activity' : counts.get(b.id) ? `${counts.get(b.id)} activities` : 'No activities')} />
        </PanelPart>
      </Panel>
    )
  }

  /** While an activity is open, a press puts it there. Otherwise it shows what goes on in the building. */
  const press = (b: Building) => {
    if (!open) {
      if (b.id !== buildingId) select(b.id)
    } else if (!activity) say('Add the activity first. Then press its building.')
    else if (placeId === b.id) say(`${activity.name} is in ${b.name} already.`)
    else setPressed({ building: b })
  }

  return {
    map: { selectedIds: open ? (placeId ? [placeId] : []) : building ? [building.id] : [], onPressBuilding: press, counts },
    discard,
    select,
    panel: panel(),
  }
}
