import { IconChevronRight } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { Count } from './components/Count'
import { CourseEditor } from './components/CourseEditor'
import { Field } from './components/Field'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { Row } from './components/Row'
import { Awaited, LoadingNote } from './components/Skeleton'
import { roomName, type Building, type Course } from './lib/campus'
import { some } from './lib/some'
import type { Tools, TabView } from './lib/tools'
import './useCourses.css'

const NEW = 'new'
/** How many rooms a card names before it only counts them. */
const NAMED = 3

/** The Courses tab: add a course, and say which rooms it is taught in. */
export function useCourses(tools: Tools): TabView {
  const { campus, loading, guard, show, phaseOf } = tools
  const [buildingId, setBuildingId] = useState<string | null>(null)
  /** The course that is open, or `new`. */
  const [open, setOpen] = useState<{ id: string; turn: number } | null>(null)
  /** The building pressed for the open course, to choose its rooms from. */
  const [pressed, setPressed] = useState<{ building: Building } | null>(null)
  /** The buildings the open course is in, saved or not. */
  const [places, setPlaces] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const building = campus.buildings.find((b) => b.id === buildingId) ?? null
  const course = campus.courses.find((c) => c.id === open?.id) ?? null

  /** In the order of the buildings and their floors. */
  const rooms = campus.buildings.flatMap((b) => b.rooms)
  const roomsOf = (c: Course) => rooms.filter((r) => c.rooms.includes(r.id))
  /** How many courses each building has. */
  const counts = new Map<string, number>()
  for (const c of campus.courses) for (const id of new Set(roomsOf(c).map((r) => r.building_id))) counts.set(id, (counts.get(id) ?? 0) + 1)

  const go = (id: string) => {
    setPressed(null)
    setOpen((was) => ({ id, turn: (was?.turn ?? 0) + 1 }))
  }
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

  /** Its rooms, or only those in the building that is open. */
  const placed = (c: Course) => {
    const its = roomsOf(c).filter((r) => !building || r.building_id === building.id)
    if (its.length === 0) return 'No room yet'
    return its.length > NAMED ? some(its.length, 'room') : its.map((r) => roomName(r, campus.codes)).join(', ')
  }
  const cards = (courses: Course[], testId: string) => (
    <ul className="use-courses__rows" data-testid={testId}>
      {courses.map((c, i) => (
        <Row key={c.id} phase={phaseOf(c.id)} className="use-courses__card" style={{ '--turn': i } as CSSProperties}>
          <button type="button" className="use-courses__open" data-testid={`courses-panel-item-${c.id}`} onClick={() => go(c.id)}>
            <span className="use-courses__text">
              <span className="use-courses__code">{c.code}</span>
              <span className="use-courses__name">{c.name}</span>
              <span className="use-courses__rooms">{placed(c)}</span>
            </span>
            <IconChevronRight className="use-courses__arrow" stroke={2} aria-hidden="true" />
          </button>
        </Row>
      ))}
    </ul>
  )

  const panel = () => {
    if (open && (course || open.id === NEW)) {
      return <CourseEditor key={open.turn} tools={tools} course={course} pressed={pressed} onPlaces={setPlaces} onBack={() => guard(() => setOpen(null))} onSaved={(id) => setOpen({ ...open, id })} />
    }
    if (building) {
      const here = campus.courses.filter((c) => roomsOf(c).some((r) => r.building_id === building.id))
      return (
        <Panel title={building.name} note={building.codes.map((c) => c.code).join(', ') || building.detail} onBack={() => guard(discard)} testId="courses-building">
          {here.length === 0 ? (
            <p className="use-courses__empty" data-testid="courses-building-empty-message">
              No course is taught here yet. Open a course to give it a room in this building.
            </p>
          ) : (
            cards(here, 'courses-building-list')
          )}
        </Panel>
      )
    }
    const words = query.trim().toLowerCase()
    const found = campus.courses.filter((c) => [c.code, c.name, ...roomsOf(c).map((r) => roomName(r, campus.codes))].some((text) => text.toLowerCase().includes(words)))
    return (
      <Panel title="Courses" note={loading ? <LoadingNote /> : 'Add a course, and choose the rooms it is taught in.'} testId="courses-panel">
        <AddButton label="New course" disabled={loading} onPress={() => go(NEW)} testId="courses-panel-add-button" />
        {(loading || campus.courses.length > 0) && (
          <PanelPart title="All courses" note={loading ? undefined : <Count value={campus.courses.length} />}>
            <Field label="Find a course" value={query} onChange={setQuery} clearable placeholder="Code, name or room" type="text" inputMode="search" data-testid="courses-panel-search-input" />
            <Awaited waiting={loading} kind="card" count={3}>
              {found.length > 0 ? (
                cards(found, 'courses-panel-list')
              ) : (
                <p className="use-courses__empty" data-testid="courses-panel-empty-message">
                  No course matches “{query.trim()}”.
                </p>
              )}
            </Awaited>
          </PanelPart>
        )}
      </Panel>
    )
  }

  /** While a course is open, a press lists the rooms of that building to choose from. Otherwise it shows the courses there. */
  const press = (b: Building) => {
    if (open) setPressed({ building: b })
    else if (b.id !== buildingId) select(b.id)
  }

  return {
    map: { selectedIds: open ? places : building ? [building.id] : [], onPressBuilding: press, counts },
    discard,
    select,
    panel: panel(),
  }
}
