/** Chiang Mai is seven hours ahead of UTC all year. */
const UTC_OFFSET = 7

/** Hours on a 24-hour clock, on the campus. */
export type Hours = { from: number; to: number }

/** The hour on the campus, with the minutes as its fraction. */
export function campusHour(now = new Date()): number {
  return ((now.getUTCHours() + UTC_OFFSET) % 24) + now.getUTCMinutes() / 60
}

const hourName = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? 'a.m.' : 'p.m.'}`

export const formatHours = ({ from, to }: Hours) => `${hourName(from)} – ${hourName(to)}`

/** A day written as 2026-12-29, said as Tue, 29 Dec wherever it is read. */
export const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
