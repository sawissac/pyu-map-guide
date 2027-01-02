import type { MapPoint } from '../../data/types'
import { alongLine } from '../../lib/roadStretch'
import { findRoute, junctionsAround, type Route } from '../../lib/routes'
import type { Choice } from '../components/Picker'
import type { Campus, Place } from './campus'

/** A route as it is drawn: ids of the places it starts, ends and passes. */
export type Drawing = { from: string | null; to: string | null; stops: string[] }

export const placeIn = (campus: Campus, id: string | null) => campus.places.find((p) => p.id === id) ?? null

/** The places of a drawing that are still there. */
export const placesOf = (campus: Campus, { from, to, stops }: Drawing) => ({ from: placeIn(campus, from), to: placeIn(campus, to), stops: stops.flatMap((id) => placeIn(campus, id) ?? []) })

/** The walk between two places, past the stops. A building that the paths do not know of is reached from where it stands. */
export function walk(from: Place | null, to: Place | null, stops: Place[] = []): Route | null {
  if (!from || !to) return null
  const via = stops.map((s) => s.key)
  const places = [from, to].filter(({ building }) => building).map(({ key, building, at }) => [key, building?.plot?.door ?? at] as const)
  return findRoute(from.key, to.key, via, Object.fromEntries(places))
}

/** The drawing with another start or end. A point that was on the way is not passed as well then. */
export const withEnd = (drawing: Drawing, end: 'from' | 'to', id: string): Drawing => ({ ...drawing, [end]: id, stops: drawing.stops.filter((stop) => stop !== id) })

/** The same walk the other way round. */
export const turnedRound = ({ from, to, stops }: Drawing): Drawing => ({ from: to, to: from, stops: stops.toReversed() })

/** The drawing past one more point, put where on the way it adds the least. */
function withStop(campus: Campus, drawing: Drawing, place: Place): Drawing {
  const { from, to, stops } = placesOf(campus, drawing)
  const line = [from, ...stops, to]
  const length = (a: Place | null, b: Place | null) => walk(a, b)?.metres ?? Infinity
  let best = { at: stops.length, more: Infinity }
  for (let i = 0; i < line.length - 1; i++) {
    const more = length(line[i], place) + length(place, line[i + 1]) - length(line[i], line[i + 1])
    if (more < best.more) best = { at: i, more }
  }
  return { from: drawing.from, to: drawing.to, stops: stops.map(({ id }) => id).toSpliced(best.at, 0, place.id) }
}

/**
 * The drawing after a press on a place: first the start, then the end, then points to walk past, and a point that is
 * passed already off again. Null for a building there, which no route can pass.
 */
export function pressed(campus: Campus, { from, to, stops }: Drawing, place: Place): Drawing | null {
  const { id } = place
  if (!from) return id === to ? { from, to, stops } : withEnd({ from, to, stops }, 'from', id)
  if (!to) return id === from ? { from: null, to, stops } : withEnd({ from, to, stops }, 'to', id)
  if (place.building) return null
  if (id === from || id === to) return { from, to, stops }
  return stops.includes(id) ? { from, to, stops: stops.filter((s) => s !== id) } : withStop(campus, { from, to, stops }, place)
}

/** How close to a spot a line has to come to go past it, in reference pixels. It cuts corners a little. */
const PASSES = 6

/** The drawing after a press on a road: led along it. `there` if it goes along it already, and null if nothing can lead it there. */
export function ledAlong(campus: Campus, drawing: Drawing, at: MapPoint): Drawing | 'there' | null {
  const ends = junctionsAround(at).flatMap((key) => campus.places.find((p) => !p.building && p.key === key) ?? [])
  // Without a start or an end yet, a road stands for its nearest point.
  if (!drawing.from || !drawing.to) return ends.length > 0 ? pressed(campus, drawing, ends[0]) : null
  const lineOf = (d: Drawing) => {
    const { from, to, stops } = placesOf(campus, d)
    return walk(from, to, stops)
  }
  const passes = (d: Drawing) => alongLine(lineOf(d)?.line ?? [[Infinity, Infinity]], at).away < PASSES
  if (passes(drawing)) return 'there'
  const fresh = ends.filter(({ id }) => id !== drawing.from && id !== drawing.to && !drawing.stops.includes(id))
  const add = (d: Drawing, place: Place) => withStop(campus, d, place)
  // One end of the stretch may be enough. Otherwise both, which leaves no way but along it.
  const tries = [...fresh.map((place) => add(drawing, place)), ...(fresh.length > 1 ? [add(add(drawing, fresh[0]), fresh[1])] : [])].filter(passes)
  return tries.toSorted((a, b) => a.stops.length - b.stops.length || (lineOf(a)?.metres ?? 0) - (lineOf(b)?.metres ?? 0))[0] ?? null
}

/** What stands on each place of a drawing: A at its start, B at its end, and numbers between. */
export function stepsOf({ from, to, stops }: ReturnType<typeof placesOf>): Map<string, string> {
  const steps = new Map(stops.map((s, i) => [s.id, String(i + 1)]))
  if (from) steps.set(from.id, 'A')
  if (to) steps.set(to.id, 'B')
  return steps
}

/** What to say when a press on the map cannot change the drawing. */
export const CANNOT = {
  building: 'A route goes along roads, not through buildings. To start or end here, first press the cross beside A or B.',
  there: 'It goes along there already.',
  road: 'A route cannot go along there: it is a dead end, or there is a shorter way between the same two points.',
}

/** The buildings by name, and then the points of the paths. */
export function choicesOf(places: Place[]): Choice[] {
  const named = places.flatMap(({ id, building }) => (building ? [{ id, label: building.name, note: building.codes.map(({ code }) => code).join(', ') || building.detail, also: `${building.detail} ${building.local_name ?? ''}` }] : []))
  const points = places.flatMap(({ id, label, building }) => (building ? [] : [{ id, label: `Point ${label}`, also: label }]))
  const byName = (a: Choice, b: Choice) => a.label.localeCompare(b.label, 'en', { numeric: true })
  return [...named.sort(byName), ...points.sort(byName)]
}
