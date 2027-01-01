import { IconArrowDown, IconArrowUp, IconPlus } from '@tabler/icons-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { roomName, semesterName, type Major, type Room, type Semester } from '../lib/campus'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { useTeaching } from '../lib/useTeaching'
import './CourseTable.css'
import { Field } from './Field'
import { Picker } from './Picker'
import { Awaited } from './Skeleton'
import { Switch } from './Switch'

type Column = 'code' | 'name' | 'majors' | 'rooms' | 'taught'

const COLUMNS: { id: Column; label: string }[] = [
  { id: 'code', label: 'Code' },
  { id: 'name', label: 'Course' },
  { id: 'majors', label: 'Majors' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'taught', label: 'Taught' },
]
/** How many rooms a row names before it only counts the rest. */
const NAMED = 3

const inOrder = new Intl.Collator('en', { numeric: true }).compare

type CourseTableProps = {
  tools: Tools
  /** Newest first. */
  semesters: Semester[]
  semester: Semester | null
  onSemester: (id: string) => void
  /** The major whose courses are listed, or null for all. */
  major: Major | null
  onMajor: (id: string | null) => void
  query: string
  onQuery: (query: string) => void
  /** The course whose form is open beside the table. */
  openId: string | null
  onOpen: (id: string) => void
  onNew: () => void
  /** Goes on to what has to be there before a course. */
  onNewMajor: () => void
}

/** Every course in rows: sorted by any column, narrowed down by major or words, and turned on for the semester right there. */
export function CourseTable({ tools, semesters, semester, onSemester, major, onMajor, query, onQuery, openId, onOpen, onNew, onNewMajor }: CourseTableProps) {
  const { campus, loading, phaseOf } = tools
  const [sort, setSort] = useState<{ by: Column; down: boolean }>({ by: 'code', down: false })
  /** The course that is asked about, as it would lose its rooms. */
  const [asked, setAsked] = useState<string | null>(null)
  const teaching = useTeaching(semester, tools)

  const open = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    if (openId) open.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [openId])

  /** In the order of the buildings and their floors. */
  const allRooms = campus.buildings.flatMap((b) => b.rooms)
  const rows = campus.courses.map((course) => {
    const ids = (semester && teaching.isOn(course) && course.taught.get(semester.id)) || []
    return { course, on: teaching.isOn(course), rooms: allRooms.filter((r) => ids.includes(r.id)), majors: campus.majors.filter((m) => course.majors.includes(m.id)) }
  })
  type Line = (typeof rows)[number]
  const nameOf = (room: Room) => roomName(room, campus.codes)
  const words = query.trim().toLowerCase()
  const inMajor = rows.filter((r) => !major || r.majors.includes(major))
  const found = inMajor.filter((r) => !words || [r.course.code, r.course.name, r.course.description, ...r.rooms.map(nameOf)].some((text) => text.toLowerCase().includes(words)))

  /** What a column is sorted by. Nothing in it comes last, whichever way it is sorted. */
  const keyOf = ({ course, majors, rooms, on }: Line) =>
    ({ code: course.code, name: course.name, majors: majors.map((m) => m.code).join(' '), rooms: rooms.map(nameOf).join(' '), taught: on ? '0' : '1' })[sort.by]
  const sorted = found.toSorted((a, b) => {
    const [one, other] = [keyOf(a), keyOf(b)]
    if (!one !== !other) return one ? -1 : 1
    return (sort.down ? -1 : 1) * inOrder(one, other) || inOrder(a.course.code, b.course.code)
  })
  const taught = inMajor.filter((r) => r.on)
  const homeless = taught.filter((r) => r.rooms.length === 0).length

  const body = () => {
    if (campus.courses.length === 0) {
      return (
        <div className="course-table__blank" data-testid="course-table-empty-message">
          <p className="course-table__blank-title">No courses yet</p>
          <p className="course-table__blank-text">{campus.majors.length === 0 ? 'A course belongs to a major. Add the first one, such as IT.' : 'Add the first course, and choose its rooms.'}</p>
          <button type="button" className="course-table__new" data-testid="course-table-first-button" onClick={campus.majors.length === 0 ? onNewMajor : onNew}>
            <IconPlus className="course-table__plus" stroke={2.25} aria-hidden="true" />
            {campus.majors.length === 0 ? 'New major' : 'New course'}
          </button>
        </div>
      )
    }
    if (sorted.length === 0) {
      return (
        <div className="course-table__blank" data-testid="course-table-none-message">
          <p className="course-table__blank-title">{words ? `Nothing matches “${query.trim()}”` : `No courses in ${major?.code} yet`}</p>
          <button type="button" className="course-table__new" data-testid="course-table-none-button" onClick={words ? () => onQuery('') : onNew}>
            {words ? 'Clear the search' : 'New course'}
          </button>
        </div>
      )
    }
    return (
      <table className="course-table__table" data-testid="course-table-list">
        <thead>
          <tr>
            {COLUMNS.map(({ id, label }) => {
              const by = sort.by === id
              const Arrow = sort.down ? IconArrowDown : IconArrowUp
              return (
                <th key={id} scope="col" className={`course-table__head course-table__head--${id}`} aria-sort={by ? (sort.down ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" className={by ? 'course-table__sort course-table__sort--selected' : 'course-table__sort'} data-testid={`course-table-sort-button-${id}`} onClick={() => setSort({ by: id, down: by && !sort.down })}>
                    {label}
                    <Arrow className="course-table__arrow" stroke={2.25} aria-hidden="true" />
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ course: c, on, rooms, majors }, i) => {
            const selected = c.id === openId
            const look = ['course-table__row', selected && 'course-table__row--selected', semester && !on && 'course-table__row--idle', phaseOf(c.id) === 'going' && 'course-table__row--leaving'].filter(Boolean).join(' ')
            return (
              <tr
                key={c.id}
                ref={selected ? open : undefined}
                className={look}
                style={{ '--turn': Math.min(i, 12) } as CSSProperties}
                aria-current={selected || undefined}
                inert={phaseOf(c.id) === 'going'}
                data-testid={`course-table-row-${c.id}`}
                onClick={(event) => {
                  // The buttons in it do their own thing.
                  if (!(event.target as Element).closest('button')) onOpen(c.id)
                }}
              >
                <td className="course-table__cell">
                  <button type="button" className="course-table__code" aria-label={`Open ${c.code}, ${c.name}`} data-testid={`course-table-open-button-${c.id}`} onClick={() => onOpen(c.id)}>
                    {c.code}
                  </button>
                </td>
                <td className="course-table__cell course-table__cell--name">
                  <span className="course-table__name">{c.name}</span>
                  {c.description && <span className="course-table__description">{c.description}</span>}
                </td>
                <td className="course-table__cell course-table__cell--majors">{majors.length > 0 ? majors.map((m) => m.code).join(', ') : 'None'}</td>
                <td className="course-table__cell">
                  {asked === c.id ? (
                    <span className="course-table__question" role="alertdialog" aria-label={`Not teach ${c.code}`} data-testid={`course-table-ask-content-${c.id}`} onKeyDown={(event) => event.key === 'Escape' && setAsked(null)}>
                      <span className="course-table__ask">Give up {some(rooms.length, 'room')}?</span>
                      <button
                        type="button"
                        className="course-table__answer course-table__answer--final"
                        autoFocus
                        data-testid={`course-table-ask-confirm-button-${c.id}`}
                        onClick={() => {
                          setAsked(null)
                          teaching.turn(c, false)
                        }}
                      >
                        Yes
                      </button>
                      <button type="button" className="course-table__answer" data-testid={`course-table-ask-cancel-button-${c.id}`} onClick={() => setAsked(null)}>
                        Keep
                      </button>
                    </span>
                  ) : rooms.length > 0 ? (
                    <span className="course-table__rooms" title={rooms.map(nameOf).join(', ')}>
                      {rooms.slice(0, NAMED).map((r) => (
                        <span key={r.id} className="course-table__room">
                          {nameOf(r)}
                        </span>
                      ))}
                      {rooms.length > NAMED && <span className="course-table__more">+{rooms.length - NAMED}</span>}
                    </span>
                  ) : (
                    on && <span className="course-table__missing">No room yet</span>
                  )}
                </td>
                <td className="course-table__cell course-table__cell--taught">
                  <Switch
                    label={selected ? `Change ${c.code} in its form` : `Teach ${c.code}${semester ? ` in ${semesterName(semester)}` : ''}`}
                    on={on}
                    busy={teaching.isBusy(c)}
                    // Its open form would not know of the change. A course without a major cannot be saved.
                    disabled={!semester || selected || majors.length === 0}
                    onChange={(next) => (!next && rooms.length > 0 ? setAsked(c.id) : teaching.turn(c, next))}
                    data-testid={`course-table-taught-switch-${c.id}`}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  const counts = (m: Major) => campus.courses.filter((c) => c.majors.includes(m.id)).length
  return (
    <section className="course-table" aria-label="All courses" data-testid="course-table-content">
      <header className="course-table__top">
        <h2 className="course-table__title">{major ? major.name : 'All courses'}</h2>
        {!loading && (
          <p className="course-table__summary" role="status" data-testid="course-table-summary-message">
            {[some(inMajor.length, 'course'), semester && `${taught.length} taught`, homeless > 0 && `${homeless} without a room`].filter(Boolean).join(' · ')}
          </p>
        )}
      </header>

      <div className="course-table__bar">
        {semester && <Picker label="Semester" search="Year" choices={semesters.map((s) => ({ id: s.id, label: semesterName(s) }))} value={semester.id} onPick={onSemester} testId="course-table-semester" />}
        <Field label="Find a course" value={query} onChange={onQuery} clearable placeholder="Code, name or room" type="text" inputMode="search" autoComplete="off" data-testid="course-table-search-input" />
        <button type="button" className="course-table__new course-table__new--main" disabled={loading || campus.majors.length === 0} data-testid="course-table-new-button" onClick={onNew}>
          <IconPlus className="course-table__plus" stroke={2.25} aria-hidden="true" />
          New course
        </button>
      </div>

      {campus.majors.length > 0 && (
        <div className="course-table__majors" role="group" aria-label="Major">
          {[null, ...campus.majors].map((m) => (
            <button key={m?.id ?? 'all'} type="button" className={m === major ? 'course-table__major course-table__major--selected' : 'course-table__major'} aria-pressed={m === major} title={m?.name} data-testid={`course-table-major-button-${m?.id ?? 'all'}`} onClick={() => onMajor(m?.id ?? null)}>
              {m?.code ?? 'All'}
              <span className="course-table__count">{m ? counts(m) : campus.courses.length}</span>
            </button>
          ))}
        </div>
      )}

      <div className="course-table__scroll">
        <Awaited waiting={loading} kind="card" count={6}>
          {body()}
        </Awaited>
      </div>
    </section>
  )
}
