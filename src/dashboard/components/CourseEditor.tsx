import { IconX } from '@tabler/icons-react'
import { useEffect, useState, type FormEvent } from 'react'
import { deleteCourse, saveCourse } from '../lib/api'
import { roomName, type Building, type Course, type Room } from '../lib/campus'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import { Count } from './Count'
import './CourseEditor.css'
import { Area, Field } from './Field'
import { Panel, PanelPart } from './Panel'
import { Picker } from './Picker'
import { RemoveButton } from './RemoveButton'
import { SaveButton } from './SaveButton'

const ANYWHERE = 'anywhere'

/** `rooms` are in the order of their ids, so that adding one and taking it off again is no change. */
type Draft = { code: string; name: string; description: string; rooms: string[] }

const draftOf = (c: Course | null): Draft => ({ code: c?.code ?? '', name: c?.name ?? '', description: c?.description ?? '', rooms: (c?.rooms ?? []).toSorted() })

type CourseEditorProps = {
  tools: Tools
  /** Null for a new one. */
  course: Course | null
  /** The building that was pressed on the map last, to choose rooms from. */
  pressed: { building: Building } | null
  /** Told which buildings to mark on the map: those of its rooms, saved or not, and the one rooms are chosen from. */
  onPlaces: (ids: string[]) => void
  onBack: () => void
  onSaved: (id: string) => void
}

/** A course: its code, name and description, and the rooms it is taught in. All of it is saved together. */
export function CourseEditor({ tools, course, pressed, onPlaces, onBack, onSaved }: CourseEditorProps) {
  const { campus, reload, onDirty, say, remove } = tools
  const [first, setFirst] = useState(() => draftOf(course))
  const [draft, setDraft] = useState(first)
  /** The building whose rooms are offered, or null for all. */
  const [fromId, setFromId] = useState<string | null>(null)
  const [seen, setSeen] = useState(pressed)
  if (pressed !== seen) {
    setSeen(pressed)
    if (pressed) setFromId(pressed.building.id)
  }
  const { state, problem, fault, run, fail, clear } = useSaving()

  const dirty = JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  const from = campus.buildings.find((b) => b.id === fromId) ?? null
  /** In the order of the buildings and their floors. One that was deleted meanwhile is left out. */
  const all = campus.buildings.flatMap((building) => building.rooms.map((room) => ({ room, building })))
  const chosen = all.filter(({ room }) => draft.rooms.includes(room.id))
  const offered = all.filter(({ room, building }) => !draft.rooms.includes(room.id) && (!from || building === from))

  const places = [...new Set([...chosen.map(({ building }) => building.id), ...(from ? [from.id] : [])])].join()
  useEffect(() => {
    onPlaces(places ? places.split(',') : [])
    return () => onPlaces([])
  }, [onPlaces, places])

  const set = (change: Partial<Draft>) => {
    clear()
    setDraft((d) => ({ ...d, ...change }))
  }
  /** The other course a room has now. It loses the room to this one. */
  const otherIn = (room: Room) => campus.courses.find((c) => c.id !== course?.id && c.rooms.includes(room.id)) ?? null
  const noteOf = (room: Room, building: Building) => {
    const other = otherIn(room)
    return [building.name, `Floor ${room.floor}`, other && `Moves here from ${other.code}`].filter(Boolean).join(' · ')
  }

  const code = draft.code.trim().toUpperCase()
  const taken = campus.courses.some((c) => c.id !== course?.id && c.code === code)
  const wrongCode = !code || taken
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (state !== 'idle') return
    if (!code) return fail('Give the course a code.')
    if (taken) return fail('Another course already has that code.')
    if (!draft.name.trim()) return fail('Give the course a name.')
    void run(async () => {
      const id = await saveCourse({ ...draft, id: course?.id ?? null, rooms: chosen.map(({ room }) => room.id) })
      const saved = draftOf((await reload()).courses.find((c) => c.id === id) ?? null)
      setFirst(saved)
      setDraft(saved)
      onSaved(id)
      say(`${saved.code} is ${course ? 'saved' : 'added'}.`)
    })
  }

  return (
    <Panel
      title={course?.code ?? 'New course'}
      note={course?.name ?? 'Rooms can be chosen now or later.'}
      onBack={onBack}
      testId="course-editor"
      foot={
        <>
          <p key={fault} className={problem ? 'course-editor__state course-editor__state--wrong' : 'course-editor__state'} role="status" data-testid="course-editor-state-message">
            {problem ?? (dirty ? 'Not saved yet' : course ? 'Everything is saved' : 'Nothing to save yet')}
          </p>
          <SaveButton form="course-editor-form" state={state} words={[course ? 'Save course' : 'Add course', 'Saving', 'Saved']} festive={!first.code} disabled={!dirty} data-testid="course-editor-submit-button" />
        </>
      }
    >
      <form id="course-editor-form" className="course-editor" noValidate onSubmit={submit}>
        <Field label="Course code" value={draft.code} onChange={(next) => set({ code: next })} clearable autoCapitalize="characters" autoComplete="off" spellCheck={false} problem={wrongCode ? problem : null} fault={fault} autoFocus={!course} data-testid="course-editor-code-input" />
        <Field label="Course name" value={draft.name} onChange={(name) => set({ name })} clearable autoComplete="off" problem={!wrongCode && !draft.name.trim() ? problem : null} fault={fault} data-testid="course-editor-name-input" />
        <Area label="Course description" value={draft.description} onChange={(description) => set({ description })} data-testid="course-editor-description-input" />

        <PanelPart title="Rooms" note={<Count value={chosen.length} />}>
          {chosen.length > 0 && (
            <ul className="course-editor__rooms" data-testid="course-editor-room-list">
              {chosen.map(({ room, building }) => {
                const name = roomName(room, campus.codes)
                return (
                  <li key={room.id} className="course-editor__room" data-testid={`course-editor-room-item-${room.id}`}>
                    <span className="course-editor__text">
                      <span className="course-editor__name">{name}</span>
                      <span className="course-editor__note">{noteOf(room, building)}</span>
                    </span>
                    <button type="button" className="course-editor__remove" aria-label={`Take off room ${name}`} data-testid={`course-editor-room-remove-button-${room.id}`} onClick={() => set({ rooms: draft.rooms.filter((id) => id !== room.id) })}>
                      <IconX className="course-editor__icon" stroke={2} aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <Picker
            label="Building"
            search="Name or code"
            choices={[{ id: ANYWHERE, label: 'All buildings' }, ...campus.buildings.map((b) => ({ id: b.id, label: b.name, note: b.codes.map((c) => c.code).join(', ') || b.detail, also: `${b.detail} ${b.local_name ?? ''}` }))]}
            value={from?.id ?? ANYWHERE}
            onPick={(id) => setFromId(id === ANYWHERE ? null : id)}
            testId="course-editor-building"
          />
          {offered.length > 0 ? (
            <Picker
              label="Add a room"
              placeholder="Choose a room"
              search="Room or building"
              choices={offered.map(({ room, building }) => ({ id: room.id, label: roomName(room, campus.codes), note: noteOf(room, building), also: room.purpose ?? '' }))}
              value={null}
              onPick={(id) => set({ rooms: [...draft.rooms, id].sort() })}
              testId="course-editor-room"
            />
          ) : (
            <p className="course-editor__empty" data-testid="course-editor-room-empty-message">
              {(from ? from.rooms : all).length > 0 ? 'Every room here is chosen already.' : 'There are no rooms here yet. Add them in the Buildings tab first.'}
            </p>
          )}
        </PanelPart>
      </form>
      {course && (
        <RemoveButton
          label="Delete course"
          question={course.rooms.length > 0 ? `Delete ${course.code}? It is taught in ${some(course.rooms.length, 'room')}. The rooms stay.` : null}
          testId="course-editor-remove"
          onRemove={() => {
            onDirty(false)
            onBack()
            remove({ ids: [course.id], name: course.code, commit: () => deleteCourse(course.id) })
          }}
        />
      )}
    </Panel>
  )
}
