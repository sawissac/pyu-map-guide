import { useMemo, useSyncExternalStore } from 'react'
import { ACTIVITIES, type Activity } from '../data/activities'
import { BUILDING_DETAILS, type BuildingDetail } from '../data/buildingDetails'
import { CAMPUS_BUILDINGS, LANDMARKS, PLACES, type Landmark, type LandmarkUse } from '../data/campus'
import { partyTheme, type PartyThemeId, type RoadSpot } from '../data/parties'
import type { MapPoint } from '../data/types'
import { campusDay } from './campusClock'
import { plotsFor, type AddedPlot } from './addedPlots'
import { findRoute, junctionAt, type Route } from './routes'

/*
 * What the map says about the campus: names, codes, rooms, activities and special routes. Admins keep it in the
 * database, at /dashboard, and it is laid over what the code knows by landmark id. Shapes and places of the 3D model
 * always come from the code. When the database cannot be reached the last copy read is used, and without one the data in
 * src/data. Anybody may read it, so nobody has to sign in.
 */

/** A walk that an admin chose for these two ends, past these junctions. */
type SpecialRoute = { from: string; to: string; via: string[]; bothWays: boolean }

/** A building or a stretch of road that an admin dressed up. `building` is the id of its landmark. */
export type CampusParty = { id: string; theme: PartyThemeId; spot: RoadSpot | { building: string; at?: MapPoint; plot?: AddedPlot } }

/** Something the admins want everybody on the map to know. `on` is the day it was made, on campus. */
export type Announcement = { id: string; title: string; message: string; on: string }

/** What visitors ask about the campus, with the walk that answers it: from one end to the other, past the junctions of `via`. */
export type CampusQuestion = { id: string; title: string; description: string | null; /** Where its route starts, or the place that is the answer by itself. */ from: string; /** Null without a route. */ to: string | null; via: string[] }

/** A course, with the rooms it is taught in. */
export type Course = { code: string; name: string; rooms: { room: string; floor: number; landmarkId: string }[] }

export type CampusData = {
  /** Everything that can be picked, buildings before places. */
  landmarks: Landmark[]
  /** Those of the university itself. */
  buildings: Landmark[]
  /** Gates, stops and shops around it. */
  places: Landmark[]
  details: Record<string, BuildingDetail>
  activities: Activity[]
  routes: SpecialRoute[]
  /** Hidden ones where work goes on. The map shows the work, but no name or marker, and they cannot be picked. */
  hiddenSites: Landmark[]
  parties: CampusParty[]
  /** Newest first. */
  announcements: Announcement[]
  /** In the order of the dashboard. */
  questions: CampusQuestion[]
  /** Those of the semester that admins show, in the order of their codes. Null while they show none. */
  semester: { year: number; number: number; courses: Course[] } | null
  /** How many visitors gave each a heart. Left out when that is not known. */
  hearts?: Record<string, number>
}

type Rows = {
  buildings: { id: string; slug: string; name: string; detail: string; local_name: string | null; about: string | null; use: LandmarkUse; floors: number | null; icon?: string | null; hearts?: number; under_construction?: boolean; created_at?: string }[]
  building_codes: { id: string; building_id: string | null; code: string; position: number }[]
  rooms: { id: string; building_id: string; code_id: string | null; floor: number; number: string; purpose: string | null }[]
  activities: { id: string; name: string; description: string }[]
  activity_sessions: { id: string; activity_id: string; building_id: string; room_id: string | null; on_date: string; start_time: string | null; end_time: string | null }[]
  map_points: { id: string; building_id: string | null; x: number | null; y: number | null }[]
  custom_routes: { id: string; from_point_id: string; to_point_id: string; both_ways: boolean }[]
  custom_route_stops: { route_id: string; position: number; point_id: string }[]
  /** Missing in copies kept from before there were any. */
  hidden_sites?: { slug: string; use: LandmarkUse; floors: number | null; created_at: string; x: number | null; y: number | null }[]
  /** The same. */
  parties?: { id: string; theme: string; building_id: string | null; road: string | null; x: number | null; y: number | null; length: number | null }[]
  /** The same. */
  announcements?: { id: string; title: string; message: string; ends_on: string | null; created_at: string }[]
  /** The same. */
  map_questions?: { id: string; title: string; description: string | null; from_point_id: string; to_point_id: string | null; via: string[] }[]
  /** The same. */
  semester?: { year: number; number: number; courses: { code: string; name: string; rooms: string[] }[] } | null
}

const BUILT_IN: CampusData = { landmarks: LANDMARKS, buildings: CAMPUS_BUILDINGS, places: PLACES, details: BUILDING_DETAILS, activities: ACTIVITIES, routes: [], hiddenSites: [], parties: [], announcements: [], questions: [], semester: null }

/** Uses that put a new building among the places nearby. */
const NEARBY: LandmarkUse[] = ['gate', 'stop', 'atm', 'store', 'sport']
/** Roof of a building that was added in the dashboard, and rim of its badges. */
const NEW_COLOR = '#7d97a0'

const inOrder = new Intl.Collator('en', { numeric: true }).compare

/** 09:30 as 9.5. */
const hourOf = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60

/** Chiang Mai is seven hours ahead of UTC all year. */
const campusTime = (date: string, hour: number) => Date.parse(`${date}T00:00:00Z`) + (hour - 7) * 3_600_000

/** When a session is over. One without an end lasts out its day, and one that ends before it starts ends the next day. */
function endOf({ on_date, start_time, end_time }: Rows['activity_sessions'][number]): number {
  if (!start_time || !end_time) return campusTime(on_date, 24)
  const end = hourOf(end_time)
  return campusTime(on_date, end < hourOf(start_time) ? end + 24 : end)
}

function compose(rows: Rows, now = Date.now()): CampusData {
  const codeOf = new Map(rows.building_codes.map((c) => [c.id, c]))
  const slugOf = new Map(rows.buildings.map((b) => [b.id, b.slug]))
  const pointOf = new Map(rows.map_points.map((p) => [p.id, p]))
  const nameOf = (room: Rows['rooms'][number]) => `${codeOf.get(room.code_id ?? '')?.code ?? ''}${room.number}`
  const at = (p?: { x: number | null; y: number | null }): MapPoint | undefined => (p && p.x !== null && p.y !== null ? [Number(p.x), Number(p.y)] : undefined)

  const laid = rows.buildings.flatMap((row): Landmark[] => {
    const known = LANDMARKS.find((l) => l.id === row.slug)
    const spot = at(rows.map_points.find((p) => p.building_id === row.id))
    if (!known && !spot) return []
    const codes = rows.building_codes
      .filter((c) => c.building_id === row.id)
      .sort((a, b) => a.position - b.position)
      .map((c) => c.code)
    return [
      {
        ...(known ?? { footprints: [], roofColor: NEW_COLOR, at: spot }),
        id: row.slug,
        codes: codes.length > 0 ? codes : undefined,
        name: row.name,
        detail: row.detail,
        localName: row.local_name ?? undefined,
        use: row.use,
        icon: row.icon ?? undefined,
        underConstruction: row.under_construction || undefined,
      },
    ]
  })
  const hidden = rows.hidden_sites ?? []
  const hiddenSites = hidden.flatMap((row): Landmark[] => {
    const known = LANDMARKS.find((l) => l.id === row.slug)
    const spot = at(row)
    if (!known && !spot) return []
    return [{ ...(known ?? { footprints: [], roofColor: NEW_COLOR, at: spot }), id: row.slug, codes: undefined, name: '', detail: '', localName: undefined, use: row.use, underConstruction: true }]
  })
  const plots = plotsFor(
    [...laid, ...hiddenSites].flatMap(({ id, at: spot, use }) => {
      const row = [...rows.buildings, ...hidden].find((b) => b.slug === id)
      return spot ? [{ id, at: spot, use, floors: row?.floors, since: row?.created_at }] : []
    }),
  )
  for (const one of [...laid, ...hiddenSites]) if (one.at) one.plot = plots.get(one.id)
  // In the order of the code, with new ones after.
  const rank = new Map(LANDMARKS.map((l, i) => [l.id, i]))
  laid.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || inOrder(a.name, b.name))
  const nearby = (l: Landmark) => (rank.has(l.id) ? PLACES.some((p) => p.id === l.id) : NEARBY.includes(l.use))
  const buildings = laid.filter((l) => !nearby(l))
  const places = laid.filter(nearby)

  const details: CampusData['details'] = {}
  for (const row of rows.buildings) {
    const inside = rows.rooms.filter((r) => r.building_id === row.id).sort((a, b) => inOrder(nameOf(a), nameOf(b)))
    const floors = Math.max(row.floors ?? 0, ...inside.map((r) => r.floor))
    details[row.slug] = {
      about: row.about ?? undefined,
      floors: floors || undefined,
      rooms: inside.length > 0 ? Array.from({ length: floors }, (_, i) => inside.filter((r) => r.floor === i + 1).map(nameOf)) : undefined,
      uses: Object.fromEntries(inside.flatMap((r) => (r.purpose ? [[nameOf(r), r.purpose]] : []))),
      elsewhere: rows.rooms
        .filter((r) => r.building_id !== row.id && codeOf.get(r.code_id ?? '')?.building_id === row.id)
        .sort((a, b) => inOrder(nameOf(a), nameOf(b)))
        .map((r) => ({ room: nameOf(r), building: rows.buildings.find((b) => b.id === r.building_id)?.name ?? 'another building', floor: r.floor })),
    }
  }

  // All of them, whatever their date: first what is still to come, soonest first, then what was, latest first.
  const listed = new Set<string>()
  const activities = rows.activity_sessions
    .map((session) => ({ session, end: endOf(session) }))
    .sort((a, b) => Number(b.end > now) - Number(a.end > now) || (a.end > now ? a.end - b.end : b.end - a.end))
    .map(({ session }) => session)
    // No dates are shown, so the same hours in the same room are said once.
    .filter((s) => {
      const key = [s.activity_id, s.building_id, s.room_id, s.start_time, s.end_time].join(' ')
      return !listed.has(key) && listed.add(key)
    })
    .flatMap((s): Activity[] => {
      const activity = rows.activities.find((a) => a.id === s.activity_id)
      const landmarkId = slugOf.get(s.building_id)
      if (!activity || !landmarkId) return []
      const room = rows.rooms.find((r) => r.id === s.room_id)
      return [
        {
          id: s.id,
          name: activity.name,
          detail: activity.description,
          room: room && nameOf(room),
          hours: s.start_time ? { from: hourOf(s.start_time), to: s.end_time ? hourOf(s.end_time) : undefined } : undefined,
          landmarkId,
        },
      ]
    })

  /** What the path finder calls a saved point. The names of junctions can move on, so those go by their spot. */
  const keyOf = (id: string): string | undefined => {
    const point = pointOf.get(id)
    if (point?.building_id) return slugOf.get(point.building_id)
    const spot = at(point)
    return spot && junctionAt(spot)?.id
  }
  const routes = rows.custom_routes.flatMap((r): SpecialRoute[] => {
    const from = keyOf(r.from_point_id)
    const to = keyOf(r.to_point_id)
    const via = rows.custom_route_stops
      .filter((s) => s.route_id === r.id)
      .sort((a, b) => a.position - b.position)
      .map((s) => keyOf(s.point_id))
    // With a point gone from the map the walk would not be the one that was chosen.
    return from && to && via.length > 0 && via.every((id) => id !== undefined) ? [{ from, to, via, bothWays: r.both_ways }] : []
  })
  const parties = (rows.parties ?? []).flatMap(({ id, theme, building_id, road, length, ...spot }): CampusParty[] => {
    const known = partyTheme(theme)
    if (!known) return []
    if (building_id) {
      const place = laid.find((l) => l.id === slugOf.get(building_id))
      return place ? [{ id, theme: known.id, spot: { building: place.id, at: place.at, plot: place.plot } }] : []
    }
    const point = at(spot)
    return road && point ? [{ id, theme: known.id, spot: { road, at: point, length } }] : []
  })
  const announcements = (rows.announcements ?? [])
    // The database leaves these out, but the copy kept here can be from before.
    .filter((a) => !a.ends_on || campusTime(a.ends_on, 24) > now)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map(({ id, title, message, created_at }): Announcement => ({ id, title, message, on: campusDay(new Date(created_at)) }))
  const questions = (rows.map_questions ?? []).flatMap(({ id, title, description, from_point_id, to_point_id, via }): CampusQuestion[] => {
    const [from, past] = [keyOf(from_point_id), via.map(keyOf)]
    if (from && !to_point_id) return [{ id, title, description, from, to: null, via: [] }]
    const to = to_point_id && keyOf(to_point_id)
    // As with the special routes, only the whole walk will do.
    return from && to && past.every((key) => key !== undefined) ? [{ id, title, description, from, to, via: past }] : []
  })
  const semester = rows.semester
    ? {
        ...rows.semester,
        courses: rows.semester.courses
          .map(({ code, name, rooms }): Course => ({
            code,
            name,
            rooms: rows.rooms
              .filter((r) => rooms.includes(r.id))
              .flatMap((r) => {
                const landmarkId = slugOf.get(r.building_id)
                return landmarkId && laid.some((l) => l.id === landmarkId) ? [{ room: nameOf(r), floor: r.floor, landmarkId }] : []
              })
              .sort((a, b) => inOrder(a.room, b.room)),
          }))
          .sort((a, b) => inOrder(a.code, b.code)),
      }
    : null
  // A database that is not updated yet has no such column.
  const hearts = rows.buildings.every((b) => b.hearts !== undefined) ? Object.fromEntries(rows.buildings.map((b) => [b.slug, b.hearts ?? 0])) : undefined
  return { landmarks: [...buildings, ...places], buildings, places, details, activities, routes, hiddenSites, parties, announcements, questions, semester, hearts }
}

const STORE_KEY = 'campus-map-data-1'
const URL_BASE = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** The most rows the database gives at a time. */
const PAGE = 1000
/** Coming back to the page reads again, but not more often than this. */
const REST = 10_000

async function read<T extends keyof Rows>(table: T, columns: string, order = 'id'): Promise<Rows[T]> {
  const all: unknown[] = []
  for (;;) {
    const answer = await fetch(`${URL_BASE}/rest/v1/${table}?select=${columns}&order=${order}&limit=${PAGE}&offset=${all.length}`, {
      headers: { apikey: KEY ?? '' },
      signal: AbortSignal.timeout(12_000),
    })
    if (!answer.ok) throw new Error(`${table}: ${answer.status}`)
    const page = (await answer.json()) as unknown[]
    all.push(...page)
    if (page.length < PAGE) return all as Rows[T]
  }
}

async function readHiddenSites(): Promise<Rows['hidden_sites']> {
  const answer = await fetch(`${URL_BASE}/rest/v1/rpc/hidden_sites`, { headers: { apikey: KEY ?? '' }, signal: AbortSignal.timeout(12_000) })
  // A database that is not updated yet does not know of it.
  return answer.ok ? ((await answer.json()) as Rows['hidden_sites']) : []
}

async function readSemester(): Promise<Rows['semester']> {
  const answer = await fetch(`${URL_BASE}/rest/v1/rpc/current_courses`, { headers: { apikey: KEY ?? '' }, signal: AbortSignal.timeout(12_000) })
  // The same.
  return answer.ok ? ((await answer.json()) as Rows['semester']) : null
}

/** For tables that came later. A database that is not updated yet does not know of them, and the rest of the campus is there without. */
async function readNewer<T extends 'parties' | 'announcements' | 'map_questions'>(table: T, columns: string, order?: string): Promise<Rows[T] | []> {
  try {
    return await read(table, columns, order)
  } catch (error) {
    if (error instanceof Error && error.message.endsWith(' 404')) return []
    throw error
  }
}

async function readAll(): Promise<Rows> {
  const [buildings, building_codes, rooms, activities, activity_sessions, map_points, custom_routes, custom_route_stops, hidden_sites, parties, announcements, map_questions, semester] = await Promise.all([
    // All of it, as asking for a column that a database not yet updated lacks would fail.
    read('buildings', '*'),
    read('building_codes', 'id,building_id,code,position'),
    read('rooms', 'id,building_id,code_id,floor,number,purpose'),
    read('activities', 'id,name,description'),
    read('activity_sessions', 'id,activity_id,building_id,room_id,on_date,start_time,end_time'),
    read('map_points', 'id,building_id,x,y'),
    read('custom_routes', 'id,from_point_id,to_point_id,both_ways'),
    read('custom_route_stops', 'route_id,position,point_id', 'route_id,position'),
    readHiddenSites(),
    readNewer('parties', 'id,theme,building_id,road,x,y,length'),
    readNewer('announcements', 'id,title,message,ends_on,created_at'),
    readNewer('map_questions', 'id,title,description,from_point_id,to_point_id,via', 'position,title,id'),
    readSemester(),
  ])
  return { buildings, building_codes, rooms, activities, activity_sessions, map_points, custom_routes, custom_route_stops, hidden_sites, parties, announcements, map_questions, semester }
}

function lastCopy(): CampusData | null {
  try {
    const saved = localStorage.getItem(STORE_KEY)
    return saved ? compose(JSON.parse(saved) as Rows) : null
  } catch {
    // Storage can be blocked, or hold something that no longer fits.
    return null
  }
}

let current: CampusData = (URL_BASE && lastCopy()) || BUILT_IN
let asked = 0
/** Whether the database has answered, or cannot. */
let settled = !URL_BASE || !KEY
const listeners = new Set<() => void>()

async function refresh() {
  if (!URL_BASE || !KEY || Date.now() - asked < REST) return
  asked = Date.now()
  try {
    const rows = await readAll()
    // Tables that were made but never filled say nothing about the campus.
    if (rows.buildings.length === 0) return
    const next = compose(rows)
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(rows))
    } catch {
      // See lastCopy. The next visit then starts from the data in the code.
    }
    // The same again would only draw everything anew.
    if (JSON.stringify(next) === JSON.stringify(current)) return
    current = next
    listeners.forEach((listener) => listener())
  } catch (error) {
    // The map works without it.
    console.warn('The campus data could not be read, so the map shows what it had.', error)
  } finally {
    if (!settled) {
      settled = true
      listeners.forEach((listener) => listener())
    }
  }
}

void refresh()
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void refresh()
})

export const campusData = () => current

export function subscribeToCampus(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useCampusData = () => useSyncExternalStore(subscribeToCampus, campusData)

/** Whether the data is as new as it gets, so that what is not in it is not there at all. */
export const useCampusSettled = () => useSyncExternalStore(subscribeToCampus, () => settled)

let plotsOf: { data: CampusData; plots: AddedPlot[] } | null = null

/** Ground that the small buildings take which were added in the dashboard. */
export function addedPlots(): AddedPlot[] {
  if (plotsOf?.data !== current) plotsOf = { data: current, plots: [...current.landmarks, ...current.hiddenSites].flatMap((l) => (l.plot ? [l.plot] : [])) }
  return plotsOf.plots
}

/** The same for a component, and the same list for as long as nothing about them changes. */
export function useAddedPlots(): AddedPlot[] {
  useCampusData()
  const key = JSON.stringify(addedPlots())
  return useMemo(() => JSON.parse(key) as AddedPlot[], [key])
}

/** The network knows nothing of added buildings. Their door, or else their spot, is reached from the nearest path. */
const addedSpots = (landmarks: Landmark[]) => Object.fromEntries(landmarks.flatMap((l) => (l.at ? [[l.id, l.plot?.door ?? l.at] as const] : [])))

/** The walk that answers a question. Null for one with a place, and when the paths no longer lead there. */
export function walkFor({ landmarks }: CampusData, { from, to, via }: CampusQuestion): Route | null {
  return to ? findRoute(from, to, via, addedSpots(landmarks)) : null
}

/** The walk to show between two ends: the one an admin chose for them, or else the shortest. */
export function walkBetween({ landmarks, routes }: CampusData, from: string, to: string): Route | null {
  const spots = addedSpots(landmarks)
  const chosen = routes.find((r) => r.from === from && r.to === to)
  const back = chosen ? undefined : routes.find((r) => r.bothWays && r.from === to && r.to === from)
  const via = chosen?.via ?? back?.via.toReversed()
  return (via && findRoute(from, to, via, spots)) ?? findRoute(from, to, [], spots)
}

/** PC 101 and pc-101 as PC101 would be, in small letters. */
const joined = (query: string) => query.replace(/[\s-]+/g, '').toLowerCase()

/** The room somebody means by typing its whole name, or enough of it to tell: PC101, or PC10. */
export function roomFor({ details }: CampusData, id: string, query: string): string | undefined {
  const words = joined(query)
  if (words.length < 3) return undefined
  return details[id]?.rooms?.flat().find((room) => room.toLowerCase().startsWith(words))
}

/** The building with the code in a room name such as GK101, for a room that is not listed in any building. */
export function buildingOfRoom(data: CampusData, query: string): { id: string; room: string } | undefined {
  const words = joined(query)
  const [, letters] = /^(\D+)\d+[a-z]?$/.exec(words) ?? []
  const building = letters && data.landmarks.find((l) => l.codes?.some((code) => code.toLowerCase() === letters))
  if (!building || data.landmarks.some((l) => roomFor(data, l.id, query))) return undefined
  return { id: building.id, room: words.toUpperCase() }
}

/** The courses somebody may mean: those whose code starts with what was typed, as CS101 or cs 101, or whose name has it. */
export function coursesFor({ semester }: CampusData, query: string): Course[] {
  const code = joined(query)
  const words = query.trim().toLowerCase()
  if (!semester || code.length < 2) return []
  const byCode = semester.courses.filter((c) => joined(c.code).startsWith(code))
  return [...byCode, ...(words.length < 3 ? [] : semester.courses.filter((c) => !byCode.includes(c) && c.name.toLowerCase().includes(words)))]
}

/** Whether a landmark answers to what was typed: its codes, names, or one of its rooms. */
export const answersTo = (data: CampusData, l: Landmark, query: string) =>
  `${l.codes?.join(' ') ?? ''} ${l.name} ${l.detail} ${l.localName ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()) || roomFor(data, l.id, query) !== undefined
