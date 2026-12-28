import { campusHour } from './campusClock'

/** The hours, on the campus clock, between which building windows and court floodlights stay dark. */
const OFF_FROM = 19
const ON_FROM = 6

export function buildingLightsOut(now = new Date()): boolean {
  const hour = campusHour(now)
  return hour >= OFF_FROM || hour < ON_FROM
}
