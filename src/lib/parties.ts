import { useCampusData, campusData, type CampusParty } from './campusData'
import { planParty, type PartyPlan } from './partyPlan'
import type { Closure } from './props'
import { roadCalled, stretchOf } from './roadStretch'

/* The parties that are on now, as they stand on the 3D map. What each is made of is worked out once and kept. */

const plans = new Map<string, PartyPlan | null>()
const keyOf = ({ theme, spot }: CampusParty) => `${theme} ${JSON.stringify(spot)}`

export function partyPlans(): PartyPlan[] {
  const { parties } = campusData()
  const wanted = new Set(parties.map(keyOf))
  for (const key of plans.keys()) if (!wanted.has(key)) plans.delete(key)
  return parties.flatMap((party) => {
    const key = keyOf(party)
    if (!plans.has(key)) plans.set(key, planParty(party.spot, party.theme))
    return plans.get(key) ?? []
  })
}

/** Stays the same for as long as the parties do, however often the data is read. */
export const usePartyKey = () => useCampusData().parties.map(keyOf).join('|')

/** How far from the edge of a road that is shut a car stays, in reference pixels. */
const CAR_ROOM = 8

/** The stretches of road that parties take. */
export const closedRoads = (): Closure[] =>
  campusData().parties.flatMap(({ spot }) => {
    if (!('road' in spot)) return []
    const points = stretchOf(spot)
    return points.length > 1 ? [{ points, room: (roadCalled(spot.road)?.width ?? 0) / 2 + CAR_ROOM }] : []
  })

/** Whether something at a party stands within `room` of a point of the world. */
export const partyInTheWay = (x: number, z: number, room: number) =>
  partyPlans().some(({ centre, reach, solids }) => Math.hypot(x - centre[0], z - centre[1]) < reach + 2 && solids.some((solid) => Math.hypot(x - solid.x, z - solid.z) < solid.radius + room))

/** Tells whether the floor of a stage or the like at a party covers a spot, or comes within `room` of it. For the parties that are on now. */
export function partyFloors(room: number) {
  const floors = partyPlans().flatMap((plan) => plan.floors)
  return (x: number, z: number) =>
    floors.some((floor) => {
      const [dx, dz, sin, cos] = [x - floor.x, z - floor.z, Math.sin(floor.turn), Math.cos(floor.turn)]
      return Math.abs(cos * dx - sin * dz) < floor.wide + room && Math.abs(sin * dx + cos * dz) < floor.deep + room
    })
}
