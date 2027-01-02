import type { LandmarkUse } from '../../data/campus'
import type { PartyThemeId, RoadSpot } from '../../data/parties'
import type { MapPoint } from '../../data/types'
import { joined, type Building, type Campus, type Rows } from './campus'
import type { Drawing } from './drawing'
import type { RoomRow } from './roomsCsv'
import { database } from './supabase'

/** Supabase gives this many rows at a time unless told otherwise. */
const PAGE = 1000

type Problem = { code?: string; message: string }

/** The API's word for a table that it cannot find. */
const NO_TABLE = 'PGRST205'

/** What went wrong, in words for the person at the screen. */
function said({ code, message }: Problem): string {
  if (message.includes('building_codes_code_key')) return 'Another building already has that code.'
  if (message.includes('rooms_code_id_number_key') || message.includes('rooms_building_id_number')) return 'That room number is already there.'
  if (message.includes('custom_routes_from_point_id_to_point_id')) return 'There is already a route between these two.'
  if (message.includes('rooms_code_id_fkey')) return 'Rooms still use this code. Give them another one first.'
  if (code === NO_TABLE && message.includes('parties')) return 'The database does not know of parties yet. Run supabase/parties.sql in the Supabase SQL editor.'
  if (message.includes('parties_building_id_key')) return 'There is a party at this building already. Reload the page to see it.'
  if (code === NO_TABLE && message.includes('announcements')) return 'The database does not know of announcements yet. Run supabase/announcements.sql in the Supabase SQL editor.'
  if ((code === NO_TABLE && message.includes('map_questions')) || (code === 'PGRST202' && message.includes('order_map_questions'))) return 'The database does not know of questions yet. Run supabase/questions.sql in the Supabase SQL editor.'
  if (message.includes('map_questions_') && message.includes('_fkey')) return 'This place is gone. Reload the page and choose another one.'
  if (message.includes('courses_code_key')) return 'Another course already has that code.'
  if (message.includes('course_rooms_room_id_fkey')) return 'One of these rooms is gone. Reload the page to see which are left.'
  if (message.includes('majors_code_key')) return 'Another major already has that code.'
  if (message.includes('semesters_year_number_key')) return 'That semester is already there.'
  if (message.includes('_semester_id_fkey') || message.includes('major_courses_major_id_fkey')) return 'The semester or a major is gone. Reload the page to see which are left.'
  if ((code === 'PGRST202' && /save_course|show_semester/.test(message)) || (code === 'PGRST204' && message.includes('is_current')) || (code === NO_TABLE && /majors|semesters|courses/.test(message))) return 'The database does not know of courses yet. Run supabase/courses.sql in the Supabase SQL editor.'
  if (code === 'PGRST202' || message.includes('needs a position')) return 'The database does not know this yet. Run supabase/buildings.sql in the Supabase SQL editor.'
  if (code === '42501' || message.includes('may not change it')) return 'Your account may not change this.'
  if (/fetch|network|load failed/i.test(message)) return 'The database cannot be reached. Check your connection and try again.'
  return message
}

function check<T>({ data, error }: { data: T; error: Problem | null }): T {
  if (error) throw new Error(said(error))
  return data
}

/** `optional` tables are empty until their own SQL file has been run, as the rest of the dashboard works without them. */
async function readAll<T>(table: string, order: string[], optional = false): Promise<T[]> {
  const all: T[] = []
  for (;;) {
    let query = database().from(table).select('*')
    for (const column of order) query = query.order(column)
    const answer = await query.range(all.length, all.length + PAGE - 1)
    if (optional && answer.error?.code === NO_TABLE) return []
    const page = (check(answer) ?? []) as T[]
    all.push(...page)
    if (page.length < PAGE) return all
  }
}

/** None until supabase/parties.sql has been run, as the rest of the dashboard works without it. */
async function readParties(): Promise<Rows['parties']> {
  const { data, error } = await database().from('parties').select('*').order('created_at').limit(PAGE)
  return error?.code === NO_TABLE ? [] : (check({ data, error }) ?? [])
}

export async function loadCampus(): Promise<Campus> {
  const [buildings, codes, rooms, activities, sessions, points, routes, stops, parties, majors, semesters, courses, majorCourses, semesterCourses, courseRooms, announcements, questions] = await Promise.all([
    readAll<Rows['buildings'][number]>('buildings', ['id']),
    readAll<Rows['codes'][number]>('building_codes', ['id']),
    readAll<Rows['rooms'][number]>('rooms', ['id']),
    readAll<Rows['activities'][number]>('activities', ['id']),
    readAll<Rows['sessions'][number]>('activity_sessions', ['id']),
    readAll<Rows['points'][number]>('map_points', ['id']),
    readAll<Rows['routes'][number]>('custom_routes', ['id']),
    readAll<Rows['stops'][number]>('custom_route_stops', ['route_id', 'position']),
    readParties(),
    readAll<Rows['majors'][number]>('majors', ['id'], true),
    readAll<Rows['semesters'][number]>('semesters', ['id'], true),
    readAll<Rows['courses'][number]>('courses', ['id'], true),
    readAll<Rows['majorCourses'][number]>('major_courses', ['major_id', 'course_id'], true),
    readAll<Rows['semesterCourses'][number]>('semester_courses', ['semester_id', 'course_id'], true),
    // Not by the semester, which the first version of this table lacks. Asking for it would fail the whole page.
    readAll<Rows['courseRooms'][number]>('course_rooms', ['room_id', 'created_at'], true),
    readAll<Rows['announcements'][number]>('announcements', ['id'], true),
    readAll<Rows['questions'][number]>('map_questions', ['id'], true),
  ])
  return joined({ buildings, codes, rooms, activities, sessions, points, routes, stops, parties, majors, semesters, courses, majorCourses, semesterCourses, courseRooms, announcements, questions })
}

/** Row level security answers a refused delete with no rows, not with an error. */
async function remove(table: string, id: string) {
  const gone = check(await database().from(table).delete().eq('id', id).select('id'))
  if (!gone?.length) throw new Error('Your account may not delete this, or it is already gone.')
}

export type BuildingDraft = {
  id: string | null
  name: string
  codes: { id?: string; code: string }[]
  detail: string
  local_name: string
  about: string
  use: LandmarkUse
  floors: number | null
  is_active: boolean
  /** Null to show the codes. */
  icon: string | null
  /** Left out to leave it as it is, which a database not yet updated takes as well. */
  under_construction?: boolean
  /** Set when a spot was pressed. Without one a new building is on no map yet. */
  at: MapPoint | null
}

export async function saveBuilding(draft: BuildingDraft): Promise<string> {
  return check(
    await database().rpc('save_building', {
      p_id: draft.id,
      p_name: draft.name.trim(),
      p_codes: draft.codes,
      p_detail: draft.detail.trim(),
      p_local_name: draft.local_name.trim() || null,
      p_about: draft.about.trim() || null,
      p_use: draft.use,
      p_floors: draft.floors,
      p_is_active: draft.is_active,
      p_x: draft.at && Math.round(draft.at[0] * 100) / 100,
      p_y: draft.at && Math.round(draft.at[1] * 100) / 100,
      // Left out it is none, which a database not yet updated takes as well.
      ...(draft.icon && { p_icon: draft.icon }),
      ...(draft.under_construction !== undefined && { p_under_construction: draft.under_construction }),
    }),
  ) as string
}
/** Two buildings trade places, with all that is said about them. */
export async function swapBuildings(one: string, other: string) {
  check(await database().rpc('swap_buildings', { p_one: one, p_other: other }))
}
/** Gives a code to another building, after the ones it has. Rooms named with it stay where they are. */
export async function moveCode(id: string, to: Building) {
  const position = Math.max(0, ...to.codes.map((c) => c.position)) + 1
  const moved = check(await database().from('building_codes').update({ building_id: to.id, position }).eq('id', id).select('id'))
  if (!moved?.length) throw new Error('Your account may not change this.')
}
/** Only one without a building, even if somebody has given it to one just now. */
export async function deleteCode(id: string) {
  const gone = check(await database().from('building_codes').delete().eq('id', id).is('building_id', null).select('id'))
  if (!gone?.length) throw new Error('It has a building again, it is already gone, or your account may not delete it.')
}
export const deleteBuilding = (id: string) => remove('buildings', id)

export type RoomDraft = { id: string | null; building_id: string; code_id: string | null; floor: number; number: string; purpose: string }

export async function saveRoom({ id, ...room }: RoomDraft) {
  const row = { ...room, number: room.number.trim(), purpose: room.purpose.trim() || null }
  const table = database().from('rooms')
  const saved = check(await (id ? table.update(row).eq('id', id) : table.insert(row)).select('id'))
  if (!saved?.length) throw new Error('Your account may not change this.')
}
export const deleteRoom = (id: string) => remove('rooms', id)

/**
 * Writes many rooms in one request, so all of them or none. One whose code and number are there already is updated. Then
 * come the buildings that have more floors than was known. If that fails, the same file can be imported again.
 */
export async function importRooms(rooms: RoomRow[], taller: { id: string; floors: number }[]) {
  if (rooms.length > 0) check(await database().from('rooms').upsert(rooms, { onConflict: 'code_id,number' }))
  for (const { id, floors } of taller) {
    const changed = check(await database().from('buildings').update({ floors }).eq('id', id).select('id'))
    if (!changed?.length) throw new Error('The rooms are saved, but not the number of floors. Your account may not change it.')
  }
}

/** How many ids fit in one request, as they go in its address. */
const BATCH = 100

/** Several rooms at once. Those that somebody else deleted meanwhile are no problem. */
export async function deleteRooms(ids: string[]) {
  let count = 0
  for (let i = 0; i < ids.length; i += BATCH) {
    count += check(await database().from('rooms').delete().in('id', ids.slice(i, i + BATCH)).select('id'))?.length ?? 0
  }
  if (count === 0) throw new Error('Your account may not delete these, or they are already gone.')
}

export type RouteDraft = { id: string | null; from: string | null; to: string | null; stops: string[]; both_ways: boolean; note: string; is_active: boolean }

export async function saveRoute(draft: RouteDraft): Promise<string> {
  return check(
    await database().rpc('save_custom_route', {
      p_id: draft.id,
      p_from: draft.from,
      p_to: draft.to,
      p_stops: draft.stops,
      p_both_ways: draft.both_ways,
      p_note: draft.note.trim() || null,
      p_is_active: draft.is_active,
    }),
  ) as string
}
export const deleteRoute = (id: string) => remove('custom_routes', id)

export type SessionDraft = { id?: string; building_id: string; room_id: string | null; on_date: string; start_time: string | null; end_time: string | null }

export async function saveActivity(activity: { id: string | null; name: string; description: string; is_active: boolean; sessions: SessionDraft[] }): Promise<string> {
  return check(
    await database().rpc('save_activity', {
      p_id: activity.id,
      p_name: activity.name.trim(),
      p_description: activity.description.trim(),
      p_is_active: activity.is_active,
      p_sessions: activity.sessions,
    }),
  ) as string
}
export const deleteActivity = (id: string) => remove('activities', id)

export type PartyDraft = { id: string | null; theme: PartyThemeId; building_id: string | null; spot: RoadSpot | null; is_active: boolean }

/** A party stays where it was made. Only its theme, its length and whether it shows can change. */
export async function saveParty({ id, theme, building_id, spot, is_active }: PartyDraft): Promise<string> {
  const table = database().from('parties')
  const change = { theme, length: spot?.length ?? null, is_active }
  const place = spot ? { road: spot.road, x: Math.round(spot.at[0] * 100) / 100, y: Math.round(spot.at[1] * 100) / 100 } : { building_id }
  const saved = check(await (id ? table.update(change).eq('id', id) : table.insert({ ...change, ...place })).select('id'))
  if (!saved?.length) throw new Error('Your account may not change this, or it is gone.')
  return saved[0].id as string
}
export const deleteParty = (id: string) => remove('parties', id)

export type MajorDraft = { id: string | null; code: string; name: string }

export async function saveMajor({ id, code, name }: MajorDraft): Promise<string> {
  const row = { code: code.trim().toUpperCase(), name: name.trim() }
  const table = database().from('majors')
  const saved = check(await (id ? table.update(row).eq('id', id) : table.insert(row)).select('id'))
  if (!saved?.length) throw new Error('Your account may not change this, or it is gone.')
  return saved[0].id as string
}
export const deleteMajor = (id: string) => remove('majors', id)

/** `is_current` shows its courses to students. Only when no other semester does. */
export async function addSemester(semester: { year: number; number: number; is_current: boolean }): Promise<string> {
  const saved = check(await database().from('semesters').insert(semester).select('id'))
  if (!saved?.length) throw new Error('Your account may not change this.')
  return saved[0].id as string
}
/** Lets students look for the courses of this semester, in place of any other. Null for none. */
export async function showSemester(id: string | null) {
  check(await database().rpc('show_semester', { p_id: id }))
}
export const deleteSemester = (id: string) => remove('semesters', id)

export type CourseDraft = {
  id: string | null
  code: string
  name: string
  description: string
  majors: string[]
  /** The semester that `taught` and `rooms` are about. Null leaves every semester as it is. */
  semester: string | null
  taught: boolean
  rooms: string[]
}

/** Saves a course with its majors and one semester of it. A room that had another course then moves to this one. */
export async function saveCourse(course: CourseDraft): Promise<string> {
  return check(
    await database().rpc('save_course', {
      p_id: course.id,
      p_code: course.code.trim().toUpperCase(),
      p_name: course.name.trim(),
      p_description: course.description.trim(),
      p_majors: course.majors,
      p_semester: course.semester,
      p_taught: course.taught,
      p_rooms: course.rooms,
    }),
  ) as string
}
export const deleteCourse = (id: string) => remove('courses', id)

export type AnnouncementDraft = { id: string | null; title: string; message: string; ends_on: string | null; is_active: boolean }

export async function saveAnnouncement({ id, title, message, ...rest }: AnnouncementDraft): Promise<string> {
  const row = { ...rest, title: title.trim(), message: message.trim() }
  const table = database().from('announcements')
  const saved = check(await (id ? table.update(row).eq('id', id) : table.insert(row)).select('id'))
  if (!saved?.length) throw new Error('Your account may not change this, or it is gone.')
  return saved[0].id as string
}
export const deleteAnnouncement = (id: string) => remove('announcements', id)

/** A question with the place or the route that answers it. A place is the start of a drawing without an end. */
export type QuestionDraft = Drawing & { id: string | null; title: string; description: string; kind: 'place' | 'route'; is_active: boolean }

/** `position` is for a new one. One that is there already keeps its place. */
export async function saveQuestion({ id, title, description, kind, from, to, stops, is_active }: QuestionDraft, position: number): Promise<string> {
  const routed = kind === 'route'
  const row = { title: title.trim(), description: description.trim() || null, from_point_id: from, to_point_id: routed ? to : null, via: routed ? stops : [], is_active }
  const table = database().from('map_questions')
  const saved = check(await (id ? table.update(row).eq('id', id) : table.insert({ ...row, position })).select('id'))
  if (!saved?.length) throw new Error('Your account may not change this, or it is gone.')
  return saved[0].id as string
}
/** Puts them in the order of `ids`. */
export async function orderQuestions(ids: string[]) {
  check(await database().rpc('order_map_questions', { p_ids: ids }))
}
export const deleteQuestion = (id: string) => remove('map_questions', id)

export type Showable = 'buildings' | 'activities' | 'custom_routes' | 'parties' | 'announcements' | 'map_questions'

/** Shows one of them to students or hides it, and leaves the rest of it as it is. */
export async function showToStudents(table: Showable, id: string, is_active: boolean) {
  const changed = check(await database().from(table).update({ is_active }).eq('id', id).select('id'))
  if (!changed?.length) throw new Error('Your account may not change this, or it is gone.')
}
