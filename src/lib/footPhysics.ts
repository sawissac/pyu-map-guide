import { dodgeCars, meets, travel } from './obstacles'

/**
 * How somebody on foot moves. `grip`: how quickly they take up what is asked, and `friction`: how quickly they slow once
 * nothing is. They go where they are sent, stop at once and stay on their feet. `kick`: the speed a car sends them off at.
 */
const FEEL = { grip: 11, friction: 12, kick: 2.5 }
const GRAVITY = 18

export type Body = {
  x: number
  z: number
  /** Speed over the ground, in world units a second. */
  vx: number
  vz: number
  /** Height off the ground, and speed upward. */
  height: number
  rise: number
}

/** Moves somebody on foot on by `step` seconds. `goal` is the speed asked for, or null to let them stop. */
export function moveOnFoot(body: Body, goal: [x: number, z: number] | null, step: number) {
  if (goal) {
    const take = 1 - Math.exp(-FEEL.grip * step)
    body.vx += (goal[0] - body.vx) * take
    body.vz += (goal[1] - body.vz) * take
  } else {
    const keep = Math.exp(-FEEL.friction * step)
    body.vx *= keep
    body.vz *= keep
    if (Math.hypot(body.vx, body.vz) < 0.15) body.vx = body.vz = 0
  }

  const normal = meets(body.x, body.z, body.vx * step, body.vz * step)
  if (normal) {
    // Against a wall, they only go along it.
    const [nx, nz] = normal
    const into = body.vx * nx + body.vz * nz
    if (into < 0) {
      body.vx -= into * nx
      body.vz -= into * nz
    }
  }
  // This also slides them round whatever they have just met, or stops them short.
  ;[body.x, body.z] = travel(body.x, body.z, body.vx * step, body.vz * step)

  const [x, z] = dodgeCars(body.x, body.z)
  const pushed = Math.hypot(x - body.x, z - body.z)
  if (pushed > 1e-3) {
    body.vx = ((x - body.x) / pushed) * FEEL.kick
    body.vz = ((z - body.z) / pushed) * FEEL.kick
    ;[body.x, body.z] = [x, z]
  }

  if (body.rise || body.height) {
    body.height += body.rise * step
    body.rise -= GRAVITY * step
    if (body.height <= 0) body.height = body.rise = 0
  }
}
