import { LANDMARKS, TRACK, type LandmarkUse } from '../../data/campus'
import type { RoadSpot } from '../../data/parties'
import type { MapPoint } from '../../data/types'
import { plotsFor, type AddedPlot } from '../../lib/addedPlots'
import { BUILDINGS } from '../../lib/plainBuildings'
import { junctionAt } from '../../lib/routes'

/* What the database holds, tied to the map that is drawn from the code. */

/** `building_id` is null for one that was taken off its building and has no other yet. */
export type Code = { id: string; building_id: string | null; code: string; position: number }
export type Room = { id: string; building_id: string; code_id: string | null; floor: number; number: string; purpose: string | null }
export type Session = {
  id: string
  activity_id: string
  building_id: string
  room_id: string | null
  on_date: string
  start_time: string | null
  end_time: string | null
}
export type BuildingRow = {
  id: string
  slug: string
  name: string
  detail: string
  local_name: string | null
  about: string | null
  use: LandmarkUse
  floors: number | null
  is_active: boolean
  /** Icon to show in place of the codes. Missing until supabase/buildings.sql has been run. */
  icon?: string | null
  /** Whether the 3D map shows it with scaffolding and a crane. Missing for as long as `icon`. */
  under_construction?: boolean
  created_at?: string
}
export type ActivityRow = { id: string; name: string; description: string; is_active: boolean }
export type PointRow = { id: string; kind: 'junction' | 'building'; label: string | null; building_id: string | null; x: number | string | null; y: number | string | null }
export type RouteRow = { id: string; from_point_id: string; to_point_id: string; both_ways: boolean; note: string | null; is_active: boolean }
export type PartyRow = {
  id: string
  theme: string
  /** Null for one on a road. */
  building_id: string | null
  road: string | null
  x: number | string | null
  y: number | string | null
  /** How much of the road it takes, or null for all of it. */
  length: number | null
  is_active: boolean
}
export type Major = { id: string; code: string; name: string }
/** `is_current` for the one whose courses students can look for. Missing until supabase/courses.sql has been run again. */
export type Semester = { id: string; year: number; number: number; is_current?: boolean }
export type CourseRow = { id: string; code: string; name: string; description: string }
export type MajorCourseRow = { major_id: string; course_id: string }
/** A course that is taught in a semester, with or without a room. */
export type SemesterCourseRow = { semester_id: string; course_id: string }
/** A room has one course at most in a semester. */
export type CourseRoomRow = { semester_id: string; room_id: string; course_id: string }
/** `ends_on` is the last day it shows, or null for no end. */
export type Announcement = { id: string; title: string; message: string; ends_on: string | null; is_active: boolean; created_at: string }
/** What visitors ask, with its answer: the route from one point to another, past the junctions of `via`. Without an end it is just the place of `from_point_id`. */
export type Question = {
  id: string
  title: string
  description: string | null
  from_point_id: string
  to_point_id: string | null
  via: string[]
  position: number
  is_active: boolean
}
export type StopRow = { route_id: string; position: number; point_id: string }

export type Building = BuildingRow & {
  /** Main one first. */
  codes: Code[]
  rooms: Room[]
  /** Where its marker stands. Null when neither the code nor the database knows. */
  at: MapPoint | null
  /** Its outlines on the map. None for a building added in the dashboard. */
  shapes: string[]
  /** Where the small building stands that the maps give to an added one, if there is room near its spot. */
  plot: AddedPlot | null
}
export type Activity = ActivityRow & { sessions: Session[] }
/** A course, with the ids of its majors. */
export type Course = CourseRow & {
  majors: string[]
  /** The semesters it is taught in, by id, each with the ids of its rooms then. */
  taught: ReadonlyMap<string, string[]>
}
/** Somewhere a route can start, end or pass. */
export type Place = {
  /** Its id in the database. */
  id: string
  /** What the path finder calls it: A1, or a building's slug. */
  key: string
  label: string
  at: MapPoint
  building: Building | null
}
export type CustomRoute = RouteRow & { stops: string[] }
/** A party, with the building it is at or the spot on a road. */
export type Party = PartyRow & { building: Building | null; spot: RoadSpot | null }

export type Campus = {
  buildings: Building[]
  codes: Code[]
  rooms: Room[]
  activities: Activity[]
  places: Place[]
  routes: CustomRoute[]
  parties: Party[]
  majors: Major[]
  /** Newest first. */
  semesters: Semester[]
  courses: Course[]
  /** Newest first. */
  announcements: Announcement[]
  /** In the order visitors see them. */
  questions: Question[]
}

export type Rows = {
  buildings: BuildingRow[]
  codes: Code[]
  rooms: Room[]
  activities: ActivityRow[]
  sessions: Session[]
  points: PointRow[]
  routes: RouteRow[]
  stops: StopRow[]
  parties: PartyRow[]
  majors: Major[]
  semesters: Semester[]
  courses: CourseRow[]
  majorCourses: MajorCourseRow[]
  semesterCourses: SemesterCourseRow[]
  courseRooms: CourseRoomRow[]
  announcements: Announcement[]
  questions: Question[]
}

export function middleOf(points: MapPoint[]): MapPoint {
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

const SHAPES_OF = new Map(LANDMARKS.map((l) => [l.id, l.footprints]))

function standsAt(slug: string): MapPoint | null {
  if (slug === 'sport-field') return TRACK.centre
  const main = BUILDINGS.find((b) => b.id === SHAPES_OF.get(slug)?.[0])
  return main ? middleOf(main.points) : null
}

/** Whether a building was added in the dashboard, so that it has no shape of its own in the code. The database names them so. */
export const isCustom = ({ slug }: Building) => slug.startsWith('new-')

const pointOf = ({ x, y }: Pick<PointRow, 'x' | 'y'>): MapPoint | null => (x === null || y === null ? null : [Number(x), Number(y)])

/** 2027, semester 1. */
export const semesterName = ({ year, number }: Pick<Semester, 'year' | 'number'>) => `${year}, semester ${number}`

export const roomName = (room: Room, codes: Code[]) => `${codes.find((c) => c.id === room.code_id)?.code ?? ''}${room.number}`

const byName = new Intl.Collator('en', { numeric: true }).compare

/** Buildings with a code first, in the order of their main codes. */
const inOrder = (a: Building, b: Building) =>
  Number(b.codes.length > 0) - Number(a.codes.length > 0) || byName(a.codes[0]?.code ?? a.name, b.codes[0]?.code ?? b.name)

export function joined(rows: Rows): Campus {
  const pointFor = new Map(rows.points.flatMap((p) => (p.building_id ? [[p.building_id, p] as const] : [])))
  const buildings = rows.buildings
    .map((row): Building => {
      const point = pointFor.get(row.id)
      return {
        ...row,
        codes: rows.codes.filter((c) => c.building_id === row.id).sort((a, b) => a.position - b.position || byName(a.code, b.code)),
        rooms: rows.rooms.filter((r) => r.building_id === row.id).sort((a, b) => a.floor - b.floor || byName(roomName(a, rows.codes), roomName(b, rows.codes))),
        at: (point && pointOf(point)) ?? standsAt(row.slug),
        shapes: SHAPES_OF.get(row.slug) ?? [],
        plot: null,
      }
    })
    .sort(inOrder)
  // The student map leaves out what is hidden, so that nothing makes way for it there. Work on it does show.
  const onMap = (b: Building) => b.is_active || (b.under_construction ?? false)
  const added = (on: boolean) => plotsFor(buildings.filter((b) => b.at && !SHAPES_OF.has(b.slug) && (on ? onMap(b) : true)).map(({ slug, at, use, floors, created_at }) => ({ id: slug, at: at as MapPoint, use, floors, since: created_at })))
  const [shown, all] = [added(true), added(false)]
  for (const b of buildings) b.plot = (onMap(b) ? shown : all).get(b.slug) ?? null
  const places = rows.points.flatMap((point): Place[] => {
    if (point.building_id) {
      const building = buildings.find((b) => b.id === point.building_id)
      return building?.at ? [{ id: point.id, key: building.slug, label: building.codes[0]?.code ?? building.name, at: building.at, building }] : []
    }
    const at = pointOf(point)
    const junction = at && junctionAt(at)
    return junction ? [{ id: point.id, key: junction.id, label: junction.id, at: junction.at, building: null }] : []
  })
  return {
    buildings,
    codes: rows.codes,
    rooms: rows.rooms,
    activities: rows.activities
      .map((a) => ({
        ...a,
        sessions: rows.sessions
          .filter((s) => s.activity_id === a.id)
          .sort((x, y) => `${x.on_date} ${x.start_time ?? ''}`.localeCompare(`${y.on_date} ${y.start_time ?? ''}`)),
      }))
      .sort((a, b) => byName(a.name, b.name)),
    places,
    routes: rows.routes.map((r) => ({
      ...r,
      stops: rows.stops.filter((s) => s.route_id === r.id).sort((a, b) => a.position - b.position).map((s) => s.point_id),
    })),
    parties: rows.parties.flatMap((row): Party[] => {
      const building = buildings.find((b) => b.id === row.building_id) ?? null
      const at = pointOf(row)
      const spot = row.road && at ? { road: row.road, at, length: row.length } : null
      return building || spot ? [{ ...row, building, spot }] : []
    }),
    majors: rows.majors.toSorted((a, b) => byName(a.code, b.code)),
    semesters: rows.semesters.toSorted((a, b) => b.year - a.year || b.number - a.number),
    courses: rows.courses
      .map((c) => ({
        ...c,
        majors: rows.majorCourses.filter((m) => m.course_id === c.id).map((m) => m.major_id),
        taught: new Map(
          rows.semesterCourses
            .filter((s) => s.course_id === c.id)
            .map((s) => [s.semester_id, rows.courseRooms.filter((r) => r.course_id === c.id && r.semester_id === s.semester_id).map((r) => r.room_id)]),
        ),
      }))
      .sort((a, b) => byName(a.code, b.code)),
    announcements: rows.announcements.toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    questions: rows.questions.toSorted((a, b) => a.position - b.position || byName(a.title, b.title)),
  }
}

export const NO_CAMPUS: Campus = { buildings: [], codes: [], rooms: [], activities: [], places: [], routes: [], parties: [], majors: [], semesters: [], courses: [], announcements: [], questions: [] }

/** The campus as it will be once some things are deleted, with all that goes with them. What is untouched stays the same object. */
export function without(campus: Campus, gone: ReadonlySet<string>): Campus {
  if (gone.size === 0) return campus
  const stays = ({ id }: { id: string }) => !gone.has(id)
  const rooms = campus.rooms.filter((r) => stays(r) && !gone.has(r.building_id))
  const left = new Set(rooms.map((r) => r.id))
  const lost = new Set(campus.places.flatMap((p) => (p.building && !stays(p.building) ? [p.id] : [])))
  return {
    buildings: campus.buildings.filter(stays).map((b) => (b.rooms.every(stays) ? b : { ...b, rooms: b.rooms.filter(stays) })),
    codes: campus.codes.filter((c) => stays(c) && !gone.has(c.building_id ?? '')),
    rooms,
    activities: campus.activities
      .filter(stays)
      .map((a) =>
        a.sessions.some((s) => gone.has(s.building_id) || gone.has(s.room_id ?? ''))
          ? { ...a, sessions: a.sessions.filter((s) => !gone.has(s.building_id)).map((s) => (gone.has(s.room_id ?? '') ? { ...s, room_id: null } : s)) }
          : a,
      ),
    places: campus.places.filter((p) => !lost.has(p.id)),
    routes: campus.routes.filter((r) => stays(r) && !lost.has(r.from_point_id) && !lost.has(r.to_point_id)),
    parties: campus.parties.filter((p) => stays(p) && !gone.has(p.building_id ?? '')),
    majors: campus.majors.filter(stays),
    semesters: campus.semesters.filter(stays),
    announcements: campus.announcements.filter(stays),
    questions: campus.questions.filter((q) => stays(q) && !lost.has(q.from_point_id) && !lost.has(q.to_point_id ?? '')),
    courses: campus.courses.filter(stays).map((c) => ({
      ...c,
      majors: c.majors.filter((id) => !gone.has(id)),
      taught: new Map([...c.taught].filter(([id]) => !gone.has(id)).map(([id, its]) => [id, its.filter((room) => left.has(room))])),
    })),
  }
}
