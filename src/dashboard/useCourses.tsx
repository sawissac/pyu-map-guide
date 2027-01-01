import { IconChevronRight, IconPencil, IconX } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { Count } from './components/Count'
import { CourseEditor } from './components/CourseEditor'
import { CourseTable } from './components/CourseTable'
import { Field } from './components/Field'
import { MajorForm } from './components/MajorForm'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { Picker } from './components/Picker'
import { RemoveButton } from './components/RemoveButton'
import { Row } from './components/Row'
import { SemesterForm } from './components/SemesterForm'
import { SemesterShown } from './components/SemesterShown'
import { Awaited, LoadingNote } from './components/Skeleton'
import { deleteMajor, deleteSemester } from './lib/api'
import { roomName, semesterName, type Course, type Major } from './lib/campus'
import { some } from './lib/some'
import type { Tools, TabView } from './lib/tools'
import { useStacked } from './lib/useSheet'
import './useCourses.css'

const NEW = 'new'
/** How many rooms a card names before it only counts them. */
const NAMED = 3

/**
 * The Courses tab: choose a semester, then a major, then add its courses and say where each is taught in that semester. It has no map.
 * The courses are in a table, with the form of one beside it. On a phone they are cards in the panel.
 */
export function useCourses(tools: Tools): TabView {
  const { campus, loading, guard, phaseOf, remove } = tools
  /** Without room for a table. */
  const narrow = useStacked()
  /** The semester everything here is about. The newest until another is chosen. */
  const [semesterId, setSemesterId] = useState<string | null>(null)
  const [majorId, setMajorId] = useState<string | null>(null)
  /** The course that is open, or `new`, and the major to add it to. */
  const [open, setOpen] = useState<{ id: string; into: Major | null; turn: number } | null>(null)
  /** The small form that is open in a list. */
  const [form, setForm] = useState<'semester' | 'major' | null>(null)
  const [query, setQuery] = useState('')

  const semesters = campus.semesters.filter((s) => phaseOf(s.id) !== 'going')
  const semester = semesters.find((s) => s.id === semesterId) ?? semesters.at(0) ?? null
  const major = campus.majors.find((m) => m.id === majorId) ?? null
  const course = campus.courses.find((c) => c.id === open?.id) ?? null

  /** In the order of the buildings and their floors. */
  const rooms = campus.buildings.flatMap((b) => b.rooms)
  /** Where a course is taught in the chosen semester. */
  const roomsOf = (c: Course) => {
    const ids = semester ? (c.taught.get(semester.id) ?? []) : []
    return rooms.filter((r) => ids.includes(r.id))
  }
  const isTaught = (c: Course) => semester !== null && c.taught.has(semester.id)
  const coursesIn = (m: Major) => campus.courses.filter((c) => c.majors.includes(m.id))
  const go = (id: string, into: Major | null = null) => {
    setForm(null)
    setOpen((was) => ({ id, into, turn: (was?.turn ?? 0) + 1 }))
  }
  const startNew = () => guard(() => go(NEW, major))
  const openMajor = (id: string | null) => {
    setForm(null)
    setMajorId(id)
  }
  const discard = () => {
    setOpen(null)
    openMajor(null)
  }
  /** Where it is taught, in a few words. */
  const placed = (c: Course) => {
    if (!semester) return null
    if (!isTaught(c)) return `Not taught in ${semesterName(semester)}`
    const its = roomsOf(c)
    if (its.length === 0) return 'No room yet'
    return its.length > NAMED ? some(its.length, 'room') : its.map((r) => roomName(r, campus.codes)).join(', ')
  }
  /** The majors of a course, without the one that is open. */
  const sharedWith = (c: Course) => {
    const codes = campus.majors.filter((m) => c.majors.includes(m.id) && m !== major).map((m) => m.code)
    if (codes.length === 0) return null
    return major ? `Also in ${codes.join(', ')}` : codes.join(', ')
  }
  const cards = (courses: Course[], testId: string) => (
    <ul className="use-courses__rows" data-testid={testId}>
      {courses.map((c, i) => (
        <Row key={c.id} phase={phaseOf(c.id)} className="use-courses__card" style={{ '--turn': i } as CSSProperties}>
          <button type="button" className={semester && !isTaught(c) ? 'use-courses__open use-courses__open--off' : 'use-courses__open'} data-testid={`courses-panel-item-${c.id}`} onClick={() => go(c.id)}>
            <span className="use-courses__text">
              <span className={semester && !isTaught(c) ? 'use-courses__code use-courses__code--off' : 'use-courses__code'}>{c.code}</span>
              <span className="use-courses__name">{c.name}</span>
              <span className="use-courses__note">{[placed(c), sharedWith(c)].filter(Boolean).join(' · ')}</span>
            </span>
            <IconChevronRight className="use-courses__arrow" stroke={2} aria-hidden="true" />
          </button>
        </Row>
      ))}
    </ul>
  )
  const semesterPicker = semester && <Picker label="Semester" search="Year" choices={semesters.map((s) => ({ id: s.id, label: semesterName(s) }))} value={semester.id} onPick={setSemesterId} testId="courses-semester" />

  const majorPanel = (m: Major) => {
    const its = coursesIn(m)
    const only = its.filter((c) => c.majors.length === 1 && phaseOf(c.id) !== 'going')
    const others = campus.courses.filter((c) => !its.includes(c) && phaseOf(c.id) !== 'going')
    return (
      <Panel title={m.name} note={m.code} onBack={() => openMajor(null)} testId="courses-major">
        {narrow && semesterPicker}
        <AddButton label="New course" onPress={startNew} testId="courses-major-add-button" />
        <PanelPart title="Courses" note={<Count value={its.length} />}>
          {!narrow ? null : its.length === 0 ? (
            <p className="use-courses__empty" data-testid="courses-major-empty-message">
              No courses in {m.code} yet.
            </p>
          ) : (
            // Those taught in the semester come first.
            cards(semester ? its.toSorted((a, b) => Number(isTaught(b)) - Number(isTaught(a))) : its, 'courses-major-list')
          )}
          {others.length > 0 && (
            <Picker label="Share a course of another major" placeholder="Choose a course" search="Code or name" choices={others.map((c) => ({ id: c.id, label: c.code, note: c.name }))} value={null} onPick={(id) => go(id, m)} testId="courses-major-share" />
          )}
        </PanelPart>
        <PanelPart title="This major">
          {form === 'major' && <MajorForm key={m.id} tools={tools} major={m} onSaved={() => setForm(null)} />}
          <div className="use-courses__actions">
            <button type="button" className="use-courses__change" aria-expanded={form === 'major'} data-testid="courses-major-change-button" onClick={() => setForm(form === 'major' ? null : 'major')}>
              {form === 'major' ? <IconX className="use-courses__icon" stroke={2} aria-hidden="true" /> : <IconPencil className="use-courses__icon" stroke={1.9} aria-hidden="true" />}
              {form === 'major' ? 'Cancel' : 'Change code or name'}
            </button>
            <RemoveButton
              label="Delete major"
              blocked={only.length > 0 ? `${some(only.length, 'course')} ${only.length === 1 ? 'is' : 'are'} only in ${m.code}. Delete ${only.length === 1 ? 'it' : 'them'} first, or give ${only.length === 1 ? 'it' : 'them'} another major.` : null}
              question={its.length > 0 ? `Delete ${m.code}? Its courses stay in their other majors.` : null}
              testId="courses-major-remove"
              onRemove={() => {
                openMajor(null)
                remove({ ids: [m.id], name: m.code, commit: () => deleteMajor(m.id) })
              }}
            />
          </div>
        </PanelPart>
      </Panel>
    )
  }

  const semesterPart = () => {
    const count = semester ? campus.courses.filter(isTaught).length : 0
    return (
      <PanelPart title={narrow || !semester ? '1. Semester' : semesterName(semester)}>
        {semester ? (
          narrow && semesterPicker
        ) : (
          <p className="use-courses__empty" data-testid="courses-semester-empty-message">
            Add the academic year and semester first. Each semester has its own courses and rooms.
          </p>
        )}
        {semester && <SemesterShown key={semester.id} tools={tools} semester={semester} />}
        {form === 'semester' && (
          <SemesterForm
            tools={tools}
            onSaved={(id) => {
              setSemesterId(id)
              setForm(null)
            }}
          />
        )}
        <div className="use-courses__actions">
          <AddButton label="New semester" open={form === 'semester'} onPress={() => setForm(form === 'semester' ? null : 'semester')} testId="courses-semester-add-button" />
          {semester && form !== 'semester' && (
            <RemoveButton
              key={semester.id}
              label="Delete semester"
              question={`Delete ${semesterName(semester)}?${count > 0 ? ` ${some(count, 'course')} ${count === 1 ? 'loses its' : 'lose their'} rooms of that semester. The courses stay.` : ''}`}
              testId="courses-semester-remove"
              onRemove={() => {
                setSemesterId(null)
                remove({ ids: [semester.id], name: semesterName(semester), commit: () => deleteSemester(semester.id) })
              }}
            />
          )}
        </div>
      </PanelPart>
    )
  }

  const majorsPart = () => (
    <PanelPart title={narrow || !semester ? '2. Major' : 'Majors'} note={<Count value={campus.majors.length} />}>
      {campus.majors.length === 0 ? (
        <p className="use-courses__empty" data-testid="courses-panel-empty-message">
          Add a major, such as IT. Then open it to add its courses.
        </p>
      ) : (
        <ul className="use-courses__rows" data-testid="courses-panel-major-list">
          {campus.majors.map((m, i) => {
            const its = coursesIn(m)
            const now = its.filter(isTaught).length
            return (
              <Row key={m.id} phase={phaseOf(m.id)} className="use-courses__card" style={{ '--turn': i } as CSSProperties}>
                <button type="button" className="use-courses__open" data-testid={`courses-panel-major-item-${m.id}`} onClick={() => openMajor(m.id)}>
                  <span className="use-courses__text">
                    <span className="use-courses__code">{m.code}</span>
                    <span className="use-courses__name">{m.name}</span>
                    <span className="use-courses__note">{its.length === 0 ? 'No courses yet' : [some(its.length, 'course'), semester && `${now} taught this semester`].filter(Boolean).join(' · ')}</span>
                  </span>
                  <IconChevronRight className="use-courses__arrow" stroke={2} aria-hidden="true" />
                </button>
              </Row>
            )
          })}
        </ul>
      )}
      {form === 'major' && <MajorForm tools={tools} major={null} onSaved={openMajor} />}
      <AddButton label="New major" open={form === 'major'} onPress={() => setForm(form === 'major' ? null : 'major')} testId="courses-panel-add-button" />
    </PanelPart>
  )

  const panel = () => {
    if (open && (course || open.id === NEW)) {
      return (
        <CourseEditor
          // What it says of the semester is for the chosen one.
          key={`${open.turn} ${semester?.id ?? ''}`}
          tools={tools}
          course={course}
          major={open.into}
          semester={semester}
          onBack={() => guard(() => setOpen(null))}
          onSaved={(id) => setOpen({ ...open, id })}
        />
      )
    }
    if (major) return majorPanel(major)

    // The table has its own search, with the same words.
    const words = narrow ? query.trim().toLowerCase() : ''
    const found = words ? campus.courses.filter((c) => [c.code, c.name, ...roomsOf(c).map((r) => roomName(r, campus.codes))].some((text) => text.toLowerCase().includes(words))) : []
    /** Left over when somebody else deleted their only major. */
    const loose = campus.courses.filter((c) => c.majors.length === 0)
    return (
      <Panel title="Courses" note={loading ? <LoadingNote /> : !narrow ? 'Press a course in the table to change it. Semesters and majors are set up here.' : 'Choose a semester, then a major to see and add its courses.'} testId="courses-panel">
        <Awaited waiting={loading} kind="card" count={3}>
          <div className="use-courses__parts">
            {semesterPart()}
            {narrow && campus.courses.length > 0 && <Field label="Find a course" value={query} onChange={setQuery} clearable placeholder="Code, name or room" type="text" inputMode="search" data-testid="courses-panel-search-input" />}
            {!words && majorsPart()}
            {narrow && !words && loose.length > 0 && <PanelPart title="Without a major">{cards(loose, 'courses-panel-loose-list')}</PanelPart>}
            {found.length > 0 && cards(found, 'courses-panel-list')}
            {words && found.length === 0 && (
              <p className="use-courses__empty" data-testid="courses-panel-none-message">
                No course matches “{query.trim()}”.
              </p>
            )}
          </div>
        </Awaited>
      </Panel>
    )
  }

  const table = (
    <CourseTable
      tools={tools}
      semesters={semesters}
      semester={semester}
      onSemester={(id) => guard(() => setSemesterId(id))}
      major={major}
      onMajor={openMajor}
      query={query}
      onQuery={setQuery}
      openId={open?.id ?? null}
      onOpen={(id) => {
        if (id !== open?.id) guard(() => go(id))
      }}
      onNew={startNew}
      onNewMajor={() =>
        guard(() => {
          setOpen(null)
          openMajor(null)
          setForm('major')
        })
      }
    />
  )

  return {
    stage: table,
    map: { selectedIds: [], onPressBuilding: () => {} },
    discard,
    // Nothing here belongs to one building.
    select: () => {},
    panel: panel(),
  }
}
