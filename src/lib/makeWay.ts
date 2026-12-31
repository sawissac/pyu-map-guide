import { BALL, character, onFoot, type Rider } from './character'
import type { ChibiFigure } from './chibiTroupe'
import { partyInTheWay } from './parties'
import type { Guest } from './partyPeople'

/*
 * The guests at a party step aside for whoever is out exploring, and go back once they have passed. They cannot be bumped
 * into, so that nobody gets stuck in a crowd. In world units.
 */

/** Half as wide as a guest, or as the boy or the girl. */
const BODY = 0.2
/** They step aside sooner, the more so in front of who comes than behind them. */
const AHEAD = 1.7
/** How quickly they step aside and back, a second. */
const QUICK = 9
/** Whoever is this high up in the air passes over them. */
const OVER = 0.6

export class WayMaker {
  private readonly homes: { x: number; z: number }[]
  private readonly aside: { x: number; z: number; /** To which side of who comes, while they are near. */ side: number }[]
  private readonly guests: Guest[]
  private readonly last = { x: 0, z: 0 }
  /** Which way whoever is out goes, or went last. */
  private readonly way = { x: 0, z: 1 }

  /** `figures` are those of the guests, where they are by themselves. */
  constructor(guests: Guest[], figures: ChibiFigure[]) {
    this.guests = guests
    this.homes = figures.map(({ at }) => ({ x: at.x, z: at.z }))
    this.aside = figures.map(() => ({ x: 0, z: 0, side: 0 }))
  }

  /** Moves the guests who are in the way, and tells whether any of them is still on the way. `placed` says that those who walk were just put where they are now. */
  update(figures: ChibiFigure[], rider: Rider | null, step: number, placed: boolean): boolean {
    const { last, way } = this
    const [dx, dz] = [character.x - last.x, character.z - last.z]
    const gone = Math.hypot(dx, dz)
    if (gone > 0.002) {
      way.x = dx / gone
      way.z = dz / gone
      last.x = character.x
      last.z = character.z
    }
    const room = BODY + (rider && onFoot(rider) ? BODY : BALL)
    const take = 1 - Math.exp(-QUICK * step)
    let busy = false
    for (const [i, guest] of this.guests.entries()) {
      if ('stays' in guest && guest.stays) continue
      const { at } = figures[i]
      const [home, aside] = [this.homes[i], this.aside[i]]
      if (placed && 'lap' in guest) {
        home.x = at.x
        home.z = at.z
      }
      let push = 0
      if (rider && character.height < OVER) {
        const [x, z] = [home.x - character.x, home.z - character.z]
        const along = (x * way.x + z * way.z) / (x * way.x + z * way.z > 0 ? AHEAD : 1)
        const off = x * -way.z + z * way.x
        if (Math.abs(along) < room && Math.abs(off) < room) {
          const wanted = Math.sqrt(room * room - along * along)
          if (!aside.side) {
            // To the side they are on already, unless something stands there.
            const near = off < 0 ? -1 : 1
            const shut = (side: number) => partyInTheWay(character.x - way.z * room * side + way.x * along, character.z + way.x * room * side + way.z * along, BODY * 0.6)
            aside.side = shut(near) && !shut(-near) ? -near : near
          }
          push = aside.side * Math.max(0, wanted - off * aside.side)
        } else aside.side = 0
      } else aside.side = 0
      const [toX, toZ] = [-way.z * push, way.x * push]
      if (!push && Math.abs(aside.x) + Math.abs(aside.z) < 0.002) {
        aside.x = aside.z = 0
      } else {
        aside.x += (toX - aside.x) * take
        aside.z += (toZ - aside.z) * take
        busy ||= Math.hypot(toX - aside.x, toZ - aside.z) > 0.004
      }
      at.x = home.x + aside.x
      at.z = home.z + aside.z
    }
    return busy
  }
}
