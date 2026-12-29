import type { SessionDraft } from './api'

/* Dates are plain days on campus, as 2027-01-08, and times are its clock, as 09:00. */

const DAY = 1440

/** Today on campus, wherever the admin is. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000)

export const daysLater = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export const dateText = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

/** The database adds seconds. */
export const clock = (time: string | null) => time?.slice(0, 5) ?? ''

export const timeText = (start: string | null, end: string | null) => (start ? (end ? `${clock(start)}–${clock(end)}` : `From ${clock(start)}`) : 'All day')

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

export const endsNextDay = ({ start_time: start, end_time: end }: Pick<SessionDraft, 'start_time' | 'end_time'>) => Boolean(start && end && minutes(end) < minutes(start))

type When = Pick<SessionDraft, 'on_date' | 'start_time' | 'end_time'>

/** From and to in minutes. Without an end it is taken to last an hour. */
function span({ on_date, start_time: start, end_time: end }: When): [number, number] {
  const day = dayNumber(on_date) * DAY
  if (!start) return [day, day + DAY]
  const from = day + minutes(start)
  if (!end) return [from, from + 60]
  return [from, day + minutes(end) + (minutes(end) < minutes(start) ? DAY : 0)]
}

export function overlap(a: When, b: When): boolean {
  if (!a.on_date || !b.on_date) return false
  const [from, to] = span(a)
  const [start, end] = span(b)
  return from < end && start < to
}
