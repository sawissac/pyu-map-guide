import { character } from './character'
import { wallTop } from './obstacles'

/*
 * Where the camera behind the character stands when buildings are about. It never goes round to another side, since
 * the character is steered by what is ahead in the picture. It only rises a little to see over what is in the way,
 * and stands a little off a wall that the character runs along. Both change bit by bit as the character moves, so that
 * the view never jumps. What still hides the character opens up around it. Lengths are in world units.
 */

const RAD = Math.PI / 180

/** Degrees above the character the camera rises to at most. Any steeper, and the way ahead would be out of sight. */
const STEEPEST = 45
/** How far apart the points are at which the way to the camera is checked for buildings. */
const STEP = 0.35
/**
 * How far beyond a roof's edge still counts as in the way: less than nothing beside the character, who may be under
 * the eaves, and a little more at the camera, which needs room around it.
 */
const LEDGE = { near: -0.6, far: 0.4 }
/**
 * Degrees either side of straight behind that are checked too, and how much a building there counts. So the camera is
 * already rising before a corner comes between.
 */
const SIDES = [
  [0, 1],
  [6, 0.6],
  [-6, 0.6],
  [12, 0.25],
  [-12, 0.25],
]

/** How far below the point the camera looks at the character itself is. */
export const BELOW = 0.4

/** Where the camera looks: at the character, or a little to the side of it, by `x` and `z`. */
type Aside = { x: number; z: number }

/** Degrees above the character from which all in one direction can be seen over, `pitch` where nothing is in the way. */
function clearPitch(x: number, y: number, z: number, aside: Aside, azimuth: number, pitch: number, distance: number) {
  const [sin, cos] = [Math.sin(azimuth * RAD), Math.cos(azimuth * RAD)]
  const low = y - BELOW
  let steep = pitch
  // A steeper camera is not as far back, so it need not clear what is beyond.
  for (let back = STEP; back < distance * Math.cos(steep * RAD); back += STEP) {
    // From the character itself, over to the camera, which stands as far aside as it looks.
    const share = back / (distance * Math.cos(steep * RAD))
    const ledge = LEDGE.near + (LEDGE.far - LEDGE.near) * Math.min(1, share)
    const top = wallTop(x + aside.x * share + sin * back, z + aside.z * share + cos * back, ledge)
    if (top <= low) continue
    // Either over it, or up until the camera stands before it.
    steep = Math.max(steep, Math.min(Math.atan2(top - low, back), Math.acos(back / distance)) / RAD)
  }
  return Math.min(steep, Math.max(pitch, STEEPEST))
}

/** Degrees the camera should rise above `pitch` for the buildings behind the character. */
export function riseOver(x: number, y: number, z: number, aside: Aside, azimuth: number, pitch: number, distance: number) {
  return Math.max(...SIDES.map(([round, share]) => (clearPitch(x, y, z, aside, azimuth + round, pitch, distance) - pitch) * share))
}

/**
 * How far inside a roof's edge something has to be to hide the character. Right beside it that takes a wall, as the
 * eaves are over its head there. `slope` is how soon the eaves count, along the way to the camera.
 */
const COVER = { near: -0.6, far: -0.05, slope: 1.6 }

/** Whether a building comes between the character and the camera, at so many degrees above it. */
export function isHidden(x: number, y: number, z: number, aside: Aside, azimuth: number, elevation: number, distance: number) {
  const [sin, cos] = [Math.sin(azimuth * RAD), Math.cos(azimuth * RAD)]
  const far = distance * Math.cos(elevation * RAD)
  const high = distance * Math.sin(elevation * RAD) + BELOW
  for (let back = STEP / 2; back < far; back += STEP) {
    const share = back / far
    const ledge = Math.min(COVER.far, COVER.near + share * COVER.slope)
    if (wallTop(x + aside.x * share + sin * back, z + aside.z * share + cos * back, ledge) > y - BELOW + high * share) return true
  }
  return false
}

/** The points around the character that are checked for roofs, and how far it is moved off one that covers half. */
const RINGS = [0.4, 0.8, 1.2]
const WAYS = 16
const ASIDE = 1
/** A roof counts fully from this far above the character. */
const ABOVE = 0.6

const AROUND = RINGS.flatMap((radius) =>
  Array.from({ length: WAYS }, (_, i) => {
    const angle = (i / WAYS) * Math.PI * 2
    return { x: Math.cos(angle), z: Math.sin(angle), radius }
  }),
)
/** What the points on one side of a line through the middle add up to. */
const HALF = AROUND.reduce((sum, way) => sum + Math.max(0, way.x), 0)

/** How far to look past the character, away from a wall beside it. Between two walls, their pulls cancel out. */
export function offWall(x: number, y: number, z: number): [x: number, z: number] {
  let [ox, oz] = [0, 0]
  for (const way of AROUND) {
    const over = Math.min(1, Math.max(0, (wallTop(x + way.x * way.radius, z + way.z * way.radius, 0) - y) / ABOVE))
    ox -= way.x * over
    oz -= way.z * over
  }
  return [(ox / HALF) * ASIDE, (oz / HALF) * ASIDE]
}

/** Seconds the camera takes to rise and to come down again. Slower down, so it does not bob from house to house. */
const EASE = { up: 0.25, down: 0.7 }
/** How quickly it moves off a wall. */
const ASIDE_EASE = 4

/** How quickly the buildings open up around the character, and the radius of the opening. */
const OPEN_EASE = 9
const OPENING = 1.7

/**
 * What the buildings do to the camera now: degrees it is raised, how fast that changes, how far it looks aside, and the
 * radius of the opening in them.
 */
export type Room = { rise: number; speed: number; x: number; z: number; opening: number }

export const openRoom = (): Room => ({ rise: 0, speed: 0, x: 0, z: 0, opening: 0 })

/** Moves the camera on by `step` seconds. Tells whether it is still on its way. */
export function easeRoom(room: Room, azimuth: number, pitch: number, distance: number, step: number): boolean {
  const { x, z, eye } = character
  const [ox, oz] = offWall(x, eye, z)
  const grip = 1 - Math.exp(-ASIDE_EASE * step)
  room.x += (ox - room.x) * grip
  room.z += (oz - room.z) * grip

  const goal = riseOver(x, eye, z, room, azimuth, pitch, distance)
  // A spring that is just stiff enough not to swing past. It speeds up and slows down, where easing alone would jerk.
  const pull = 2 / (goal > room.rise ? EASE.up : EASE.down)
  const fade = Math.exp(-pull * step)
  const off = room.rise - goal
  const push = (room.speed + pull * off) * step
  room.speed = (room.speed - pull * push) * fade
  room.rise = Math.max(0, goal + (off + push) * fade)

  const wanted = isHidden(x, eye, z, room, azimuth, pitch + room.rise, distance) ? OPENING : 0
  room.opening += (wanted - room.opening) * (1 - Math.exp(-OPEN_EASE * step))
  if (Math.abs(wanted - room.opening) < 0.01) room.opening = wanted
  return room.opening !== wanted || Math.abs(room.rise - goal) > 0.02 || Math.hypot(ox - room.x, oz - room.z) > 0.002
}
