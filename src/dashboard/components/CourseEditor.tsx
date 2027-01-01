import { IconX } from '@tabler/icons-react'
import { useEffect, useState, type FormEvent } from 'react'
import { deleteCourse, saveCourse } from '../lib/api'
import { roomName, semesterName, type Building, type Course, type Major, type Room, type Semester } from '../lib/campus'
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
import { Tick } from './Tick'

const ANYWHERE = 'anywhere'

/** `majors` and `rooms` are in the order of their ids, so that adding one and taking it off again is no change. */
type Draft = { code: string; name: string; description: string; majors: string[]; taught: boolean; rooms: string[] }

const draftOf = (c: Course, semester: Semester | null): Draft => ({
  code: c.code,
  name: c.name,
  description: c.description,
  majors: c.majors.toSorted(),
  taught: semester !== null && c.taught.has(semester.id),
  rooms: (semester ? (c.taught.get(semester.id) ?? []) : []).toSorted(),
})

type CourseEditorProps = {
  tools: Tools
  /** Null for a new one. */
  course: Course | null
  /** The major it was opened from. A new course starts in it, and one of another major is added to it. */
  major: Major | null
  /** The semester whose rooms are chosen here. Null while there is none. */
  semester: Semester | null
  onBack: () => void
  onSaved: (id: string) => void
}

/** A course: what it is, the majors it is in, and where it is taught in the chosen semester. All of it is saved together. */
export function CourseEditor({ tools, course, major, semester, onBack, onSaved }: CourseEditorProps) {
  const { campus, reload, onDirty, say, remove } = tools
  const [first, setFirst] = useState<Draft>(() => (course ? draftOf(course, semester) : { code: '', name: '', description: '', majors: major ? [major.id] : [], taught: semester !== null, rooms: [] }))
  const [draft, setDraft] = useState<Draft>(() => (major && !first.majors.includes(major.id) ? { ...first, majors: [...first.majors, major.id].sort() } : first))
  /** The building whose rooms are offered, or null for all. */
  const [fromId, setFromId] = useState<string | null>(null)
  const { state, problem, fault, run, fail, clear } = useSaving()

  const dirty = JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  const choosing = semester !== null && draft.taught
  const from = campus.buildings.find((b) => b.id === fromId) ?? null
  /** In the order of the buildings and their floors. One that was deleted meanwhile is left out. */
  const all = campus.buildings.flatMap((building) => building.rooms.map((room) => ({ room, building })))
  const chosen = choosing ? all.filter(({ room }) => draft.rooms.includes(room.id)) : []
  const offered = all.filter(({ room, building }) => !draft.rooms.includes(room.id) && (!from || building === from))
  const majors = campus.majors.filter((m) => draft.majors.includes(m.id))
  const otherMajors = campus.majors.filter((m) => !draft.majors.includes(m.id))

  const set = (change: Partial<Draft>) => {
    clear()
    setDraft((d) => ({ ...d, ...change }))
  }
  /** The other course a room has in this semester. It loses the room to this one. */
  const otherIn = (room: Room) => (semester && campus.courses.find((c) => c.id !== course?.id && c.taught.get(semester.id)?.includes(room.id))) ?? null
  const noteOf = (room: Room, building: Building) => {
    const other = otherIn(room)
    return [building.name, `Floor ${room.floor}`, other && `Moves here from ${other.code}`].filter(Boolean).join(' · ')
  }

  const code = draft.code.trim().toUpperCase()
  const twin = campus.courses.find((c) => c.id !== course?.id && c.code === code)
  const wrongCode = !code || twin !== undefined
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (state !== 'idle') return
    if (!code) return fail('Give the course a code.')
    if (twin) return fail(`${code} is already there, as ${twin.name}.`)
    if (!draft.name.trim()) return fail('Give the course a name.')
    if (majors.length === 0) return fail('Choose a major for the course.')
    void run(async () => {
      const id = await saveCourse({ ...draft, id: course?.id ?? null, majors: majors.map((m) => m.id), semester: semester?.id ?? null, rooms: chosen.map(({ room }) => room.id) })
      const saved = (await reload()).courses.find((c) => c.id === id)
      if (!saved) throw new Error('It is saved, but somebody has deleted it since.')
      setFirst(draftOf(saved, semester))
      setDraft(draftOf(saved, semester))
      onSaved(id)
      say(`${saved.code} is ${course ? 'saved' : 'added'}.`)
    })
  }

  return (
    <Panel
      title={course?.code ?? 'New course'}
      note={course?.name ?? (major && `In ${major.name}`)}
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

        <PanelPart title="Majors" note={<Count value={majors.length} />}>
          {majors.length > 0 && (
            <ul className="course-editor__rows" data-testid="course-editor-major-list">
              {majors.map((m) => (
                <li key={m.id} className="course-editor__row" data-testid={`course-editor-major-item-${m.id}`}>
                  <span className="course-editor__text">
                    <span className="course-editor__name">{m.code}</span>
                    <span className="course-editor__note">{m.name}</span>
                  </span>
                  {majors.length > 1 && (
                    <button type="button" className="course-editor__remove" aria-label={`Take it out of ${m.code}`} data-testid={`course-editor-major-remove-button-${m.id}`} onClick={() => set({ majors: draft.majors.filter((id) => id !== m.id) })}>
                      <IconX className="course-editor__icon" stroke={2} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {otherMajors.length > 0 && (
            <Picker label={majors.length > 0 ? 'Share it with another major' : 'Major'} placeholder="Choose a major" search="Code or name" choices={otherMajors.map((m) => ({ id: m.id, label: m.code, note: m.name }))} value={null} onPick={(id) => set({ majors: [...draft.majors, id].sort() })} testId="course-editor-major" />
          )}
        </PanelPart>

        {semester ? (
          <PanelPart title={semesterName(semester)} note={choosing ? some(chosen.length, 'room') : undefined}>
            <Tick label="Taught in this semester" checked={draft.taught} onChange={(taught) => set({ taught })} data-testid="course-editor-taught-input" />
            {chosen.length > 0 && (
              <ul className="course-editor__rows" data-testid="course-editor-room-list">
                {chosen.map(({ room, building }) => {
                  const name = roomName(room, campus.codes)
                  return (
                    <li key={room.id} className="course-editor__row" data-testid={`course-editor-room-item-${room.id}`}>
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
            {choosing && (
              <Picker
                label="Building"
                search="Name or code"
                choices={[{ id: ANYWHERE, label: 'All buildings' }, ...campus.buildings.map((b) => ({ id: b.id, label: b.name, note: b.codes.map((c) => c.code).join(', ') || b.detail, also: `${b.detail} ${b.local_name ?? ''}` }))]}
                value={from?.id ?? ANYWHERE}
                onPick={(id) => setFromId(id === ANYWHERE ? null : id)}
                testId="course-editor-building"
              />
            )}
            {choosing &&
              (offered.length > 0 ? (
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
              ))}
          </PanelPart>
        ) : (
          <p className="course-editor__empty" data-testid="course-editor-semester-empty-message">
            Rooms are chosen for each semester. Go back and add a semester first.
          </p>
        )}
      </form>
      {course && (
        <RemoveButton
          label="Delete course"
          question={course.taught.size > 0 || course.majors.length > 1 ? `Delete ${course.code} for good? It goes from ${some(course.majors.length, 'major')} and ${some(course.taught.size, 'semester')}. The rooms stay.` : null}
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
