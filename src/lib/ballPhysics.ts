import { bridgeHeight } from './bridges'
import { dodgeCars, meets, travel } from './obstacles'

/**
 * The weight of the ball. `grip`: how quickly it takes up what is asked, so that it drifts through turns. `friction`:
 * how quickly it slows when left to roll. `bounce` and `land`: the share of its speed it keeps off a wall and off the
 * ground, where it hits faster than `hardly` or `softly`. `downhill`: the pull of a slope. `kick`: the speed a car
 * sends it rolling off at.
 */
const BALL_FEEL = { grip: 3, friction: 1.1, bounce: 0.55, hardly: 4, land: 0.4, softly: 1.6, downhill: 9, kick: 4 }
const GRAVITY = 18
const SLOPE_REACH = 0.2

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

/** Moves the ball on by `step` seconds. `goalX`, `goalZ` is the speed asked for, or null to leave it rolling. */
export function moveBall(ball: Body, goal: [x: number, z: number] | null, step: number) {
  const { grip, friction, bounce, hardly, land, softly, downhill, kick } = BALL_FEEL
  if (goal) {
    const take = 1 - Math.exp(-grip * step)
    ball.vx += (goal[0] - ball.vx) * take
    ball.vz += (goal[1] - ball.vz) * take
  } else {
    const keep = Math.exp(-friction * step)
    ball.vx *= keep
    ball.vz *= keep
  }
  // Down the slopes of the bridges.
  if (!ball.height) {
    const { x, z } = ball
    ball.vx -= ((bridgeHeight(x + SLOPE_REACH, z) - bridgeHeight(x - SLOPE_REACH, z)) / (SLOPE_REACH * 2)) * downhill * step
    ball.vz -= ((bridgeHeight(x, z + SLOPE_REACH) - bridgeHeight(x, z - SLOPE_REACH)) / (SLOPE_REACH * 2)) * downhill * step
  }
  if (!goal && Math.hypot(ball.vx, ball.vz) < 0.15) ball.vx = ball.vz = 0

  const normal = meets(ball.x, ball.z, ball.vx * step, ball.vz * step)
  if (normal) {
    const [nx, nz] = normal
    const into = ball.vx * nx + ball.vz * nz
    // Hit hard, it comes back off. Pressed gently, it only runs along.
    if (into < 0) {
      const back = -into > hardly ? 1 + bounce : 1
      ball.vx -= back * into * nx
      ball.vz -= back * into * nz
    }
  }
  // This also slides it round whatever it has just met, or stops it short.
  ;[ball.x, ball.z] = travel(ball.x, ball.z, ball.vx * step, ball.vz * step)

  const [x, z] = dodgeCars(ball.x, ball.z)
  const pushed = Math.hypot(x - ball.x, z - ball.z)
  if (pushed > 1e-3) {
    ball.vx = ((x - ball.x) / pushed) * kick
    ball.vz = ((z - ball.z) / pushed) * kick
    ;[ball.x, ball.z] = [x, z]
  }

  if (ball.rise || ball.height) {
    ball.height += ball.rise * step
    ball.rise -= GRAVITY * step
    if (ball.height <= 0) {
      ball.height = 0
      ball.rise = -ball.rise > softly ? -ball.rise * land : 0
    }
  }
}
