/** Chiang Mai is seven hours ahead of UTC all year. */
const UTC_OFFSET = 7

/** Hours on a 24-hour clock, on the campus. */
export type Hours = { from: number; to?: number }

/** The hour on the campus, with the minutes as its fraction. */
export function campusHour(now = new Date()): number {
  return ((now.getUTCHours() + UTC_OFFSET) % 24) + now.getUTCMinutes() / 60
}

const twoDigits = (n: number) => String(n).padStart(2, '0')

/** 9.5 is 09:30 AM. */
const hourName = (hour: number) => {
  const whole = Math.floor(hour)
  const minutes = Math.round((hour - whole) * 60)
  return `${twoDigits(whole % 12 || 12)}:${twoDigits(minutes)} ${whole % 24 < 12 ? 'AM' : 'PM'}`
}

export const formatHours = ({ from, to }: Hours) => (to === undefined ? `From ${hourName(from)}` : `${hourName(from)} – ${hourName(to)}`)

const campusDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' })

/** The day on the campus at some moment, as 2027-01-08. */
export const campusDay = (at: Date) => campusDate.format(at)

const dayName = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** 2027-01-08 is 8 January 2027. */
export const formatDay = (day: string) => dayName.format(new Date(`${day}T00:00:00Z`))
