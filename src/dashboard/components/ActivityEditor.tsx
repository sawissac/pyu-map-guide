import { IconCalendarPlus, IconX } from '@tabler/icons-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { deleteActivity, saveActivity, type SessionDraft } from '../lib/api'
import { roomName, type Activity, type Building } from '../lib/campus'
import { some } from '../lib/some'
import { clock, daysLater, endsNextDay, overlap, today } from '../lib/times'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import './ActivityEditor.css'
import { Count } from './Count'
import { Area, Field } from './Field'
import { AddButton, Panel, PanelPart } from './Panel'
import { Picker } from './Picker'
import { RemoveButton } from './RemoveButton'
import { SaveButton } from './SaveButton'
import { Tick } from './Tick'

const NO_ROOM = 'none'
const NO_PLACE = 'none'

type Row = SessionDraft & { key: string }
type Draft = { name: string; description: string; is_active: boolean; sessions: Row[] }

const draftOf = (a: Activity | null): Draft => ({
  name: a?.name ?? '',
  description: a?.description ?? '',
  is_active: a?.is_active ?? true,
  sessions:
    a?.sessions.map(({ id, building_id, room_id, on_date, start_time, end_time }) => ({ key: id, id, building_id, room_id, on_date, start_time: clock(start_time) || null, end_time: clock(end_time) || null })) ?? [],
})

type ActivityEditorProps = {
  tools: Tools
  /** Null for a new one, which is saved before it can go anywhere. */
  activity: Activity | null
  /** A building to assign it to right away. */
  start: Building | null
  /** The building that was pressed on the map last, to assign it to instead. */
  pressed: { building: Building } | null
  /** Told which building it is in, saved or not. */
  onPlace: (id: string | null) => void
  onBack: () => void
  onSaved: (id: string) => void
}

/** A time in a building, for today until somebody chooses. */
const timeIn = (building: Building, key: string): Row => ({ key, building_id: building.id, room_id: null, on_date: today(), start_time: null, end_time: null })

/** All times in one building, since an activity has one place. A room belongs to its building, so it does not come along. */
const movedTo = (building: Building, sessions: Row[]): Row[] =>
  sessions.length === 0 ? [timeIn(building, 'first')] : sessions.map((s) => (s.building_id === building.id ? s : { ...s, building_id: building.id, room_id: null }))

/** An activity: what it is first, and once that is saved, the one building it is in with the times there. */
export function ActivityEditor({ tools, activity, start, pressed, onPlace, onBack, onSaved }: ActivityEditorProps) {
  const { campus, reload, onDirty, say } = tools
  const made = useRef(0)
  const [first, setFirst] = useState(() => draftOf(activity))
  const [draft, setDraft] = useState<Draft>(() => (start ? { ...first, sessions: movedTo(start, first.sessions) } : first))
  const [seen, setSeen] = useState(pressed)
  if (pressed !== seen) {
    setSeen(pressed)
    if (pressed) setDraft({ ...draft, sessions: movedTo(pressed.building, draft.sessions) })
  }
  const { state, problem, fault, run, fail, clear } = useSaving()

  const dirty = JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  const placeId = draft.sessions[0]?.building_id ?? null
  const place = campus.buildings.find((b) => b.id === placeId)
  useEffect(() => {
    onPlace(placeId)
    return () => onPlace(null)
  }, [onPlace, placeId])

  /** A new one comes in at the end, which can be out of sight. */
  const rows = useRef<HTMLDivElement>(null)
  const count = useRef(draft.sessions.length)
  useEffect(() => {
    if (draft.sessions.length > count.current) rows.current?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    count.current = draft.sessions.length
  }, [draft.sessions.length])

  const set = (change: Partial<Draft>) => {
    clear()
    setDraft((d) => ({ ...d, ...change }))
  }
  const setRow = (key: string, change: Partial<Row>) => set({ sessions: draft.sessions.map((s) => (s.key === key ? { ...s, ...change } : s)) })
  const newKey = () => `new-${(made.current += 1)}`
  const assign = (id: string) => {
    const building = campus.buildings.find((b) => b.id === id)
    set({ sessions: building ? movedTo(building, draft.sessions) : [] })
  }
  const buildings = campus.buildings.map((b) => ({ id: b.id, label: b.name, note: b.codes.map((c) => c.code).join(', ') || b.detail, also: `${b.detail} ${b.local_name ?? ''}` }))
  /** The same a week on, after the last one that is like it. */
  const repeat = (row: Row) => {
    const next = [...draft.sessions]
    next.splice(next.indexOf(row) + 1, 0, { ...row, id: undefined, key: newKey(), on_date: daysLater(row.on_date, 7) })
    set({ sessions: next })
  }

  /** What else is in the room at that time. Allowed, but said. */
  const clash = (row: Row): string | null => {
    if (!row.room_id) return null
    const others = campus.activities.filter((a) => a.id !== activity?.id).flatMap((a) => a.sessions.map((s) => ({ name: a.name, s })))
    const own = draft.sessions.filter((s) => s.key !== row.key).map((s) => ({ name: 'another time of this activity', s }))
    return [...others, ...own].find(({ s }) => s.room_id === row.room_id && overlap(row, s))?.name ?? null
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (state !== 'idle') return
    if (!draft.name.trim()) return fail('Give the activity a name.')
    if (draft.sessions.some((s) => !s.on_date)) return fail('Every time needs a date.')
    if (draft.sessions.some((s) => s.end_time && !s.start_time)) return fail('A time with an end needs a start too.')
    if (draft.sessions.some((s) => s.end_time && s.end_time === s.start_time)) return fail('A time cannot end when it starts.')
    void run(async () => {
      const id = await saveActivity({ ...draft, id: activity?.id ?? null, sessions: draft.sessions.map(({ id, building_id, room_id, on_date, start_time, end_time }) => ({ id, building_id, room_id, on_date, start_time, end_time })) })
      const saved = draftOf((await reload()).activities.find((a) => a.id === id) ?? null)
      setFirst(saved)
      setDraft(saved)
      onSaved(id)
      say(activity ? `${saved.name} is saved.` : `${saved.name} is added. Now assign it to a building.`)
    })
  }

  return (
    <Panel
      title={activity?.name ?? 'New activity'}
      note={activity ? (place ? `In ${place.name}` : 'Not on the map yet. Assign it to a building.') : 'Add it first. Then assign it to a building.'}
      onBack={onBack}
      testId="activity-editor"
      foot={
        <>
          <p key={fault} className={problem ? 'activity-editor__state activity-editor__state--wrong' : 'activity-editor__state'} role="status" data-testid="activity-editor-state-message">
            {problem ?? (dirty ? 'Not saved yet' : 'Everything is saved')}
          </p>
          <SaveButton form="activity-editor-form" state={state} words={[activity ? 'Save activity' : 'Add activity', 'Saving', 'Saved']} festive={!first.name} disabled={!dirty} data-testid="activity-editor-submit-button" />
        </>
      }
    >
      <form id="activity-editor-form" className="activity-editor" noValidate onSubmit={submit}>
        <Field label="Name" value={draft.name} onChange={(name) => set({ name })} clearable problem={!draft.name.trim() ? problem : null} fault={fault} autoFocus={!activity} data-testid="activity-editor-name-input" />
        <Area label="Description" value={draft.description} onChange={(description) => set({ description })} data-testid="activity-editor-description-input" />
        <Tick label="Show it to students" checked={draft.is_active} onChange={(is_active) => set({ is_active })} data-testid="activity-editor-active-input" />

        {activity && (
          <PanelPart title="Where and when" note={<Count value={draft.sessions.length} />}>
            <Picker label="Building" placeholder="Choose one, or press it on the map" search="Name or code" choices={place ? [{ id: NO_PLACE, label: 'No building', note: 'Takes it off the map, with its times' }, ...buildings] : buildings} value={placeId} onPick={assign} testId="activity-editor-assign" />
            <div ref={rows} className="activity-editor__times">
              {draft.sessions.map((row, i) => {
                const other = clash(row)
                return (
                  <fieldset key={row.key} className="activity-editor__time" data-testid={`activity-editor-time-item-${row.key}`}>
                    <legend className="activity-editor__legend">Time {i + 1}</legend>
                    <div className="activity-editor__pair">
                      <Field label="Date" type="date" value={row.on_date} onChange={(on_date) => setRow(row.key, { on_date })} data-testid={`activity-editor-date-input-${row.key}`} />
                      <Picker
                        label="Room"
                        choices={[{ id: NO_ROOM, label: 'Whole building' }, ...(place?.rooms.map((r) => ({ id: r.id, label: roomName(r, campus.codes), note: [`Floor ${r.floor}`, r.purpose].filter(Boolean).join(' · ') })) ?? [])]}
                        value={row.room_id ?? NO_ROOM}
                        onPick={(id) => setRow(row.key, { room_id: id === NO_ROOM ? null : id })}
                        testId={`activity-editor-room-${row.key}`}
                      />
                      <Field label="Starts" type="time" value={row.start_time ?? ''} onChange={(time) => setRow(row.key, { start_time: time || null })} data-testid={`activity-editor-start-input-${row.key}`} />
                      <Field label="Ends" type="time" value={row.end_time ?? ''} onChange={(time) => setRow(row.key, { end_time: time || null })} data-testid={`activity-editor-end-input-${row.key}`} />
                    </div>
                    {endsNextDay(row) && <p className="activity-editor__note">It ends on the next day.</p>}
                    {other && (
                      <p className="activity-editor__note activity-editor__note--clash" role="status" data-testid={`activity-editor-clash-message-${row.key}`}>
                        The room is taken then by {other}. You can still save.
                      </p>
                    )}
                    <div className="activity-editor__row">
                      <button type="button" className="activity-editor__small" disabled={!row.on_date} data-testid={`activity-editor-repeat-button-${row.key}`} onClick={() => repeat(row)}>
                        <IconCalendarPlus className="activity-editor__icon" stroke={1.9} aria-hidden="true" />
                        Again a week later
                      </button>
                      {draft.sessions.length > 1 && (
                        <button type="button" className="activity-editor__small" data-testid={`activity-editor-time-remove-button-${row.key}`} onClick={() => set({ sessions: draft.sessions.filter((s) => s !== row) })}>
                          <IconX className="activity-editor__icon" stroke={2} aria-hidden="true" />
                          Take off
                        </button>
                      )}
                    </div>
                  </fieldset>
                )
              })}
            </div>
            {place && <AddButton label="Add another time" onPress={() => set({ sessions: [...draft.sessions, timeIn(place, newKey())] })} testId="activity-editor-time-add-button" />}
          </PanelPart>
        )}
      </form>
      {activity && (
        <RemoveButton
          label="Delete activity"
          question={`Delete ${activity.name}${activity.sessions.length > 0 ? ` with its ${some(activity.sessions.length, 'time')}` : ''}? This cannot be undone.`}
          testId="activity-editor-remove"
          onRemove={async () => {
            await deleteActivity(activity.id)
            onDirty(false)
            onBack()
            await reload()
            say(`${activity.name} is deleted.`)
          }}
        />
      )}
    </Panel>
  )
}
