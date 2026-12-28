import { offMap } from './obstacles'

/**
 * The weight of the bird. `grip`: how quickly its flight swings round to where it heads, so that it drifts through
 * turns. `glide` and `brake`: how quickly it slows when coasting, and when held back. `flap` and `weight`: the pull up
 * of its wings and down of the earth. `climb` and `sink`: the fastest it goes up and down. `swoop`: the speed it gains
 * from the height it loses. `lift`: how fast it gets over a roof in its way. `edge`: the share of its speed it keeps
 * off the edge of the map.
 */
const BIRD_FEEL = { grip: 2.6, glide: 0.8, brake: 3, flap: 14, weight: 6, climb: 5, sink: 1.8, swoop: 1, lift: 10, ceiling: 18, edge: 0.4 }

export type Flyer = {
  x: number
  z: number
  /** Speed over the ground, in world units a second. */
  vx: number
  vz: number
  height: number
  /** Speed upward. */
  rise: number
}

export type Flight = {
  heading: number
  /** The speed asked for, ahead. 0 leaves it coasting. */
  pace: number
  braking: boolean
  flapping: boolean
  /** As low as it may be here, over the ground or a roof. */
  floor: number
}

/** Moves the bird on by `step` seconds. */
export function moveBird(bird: Flyer, { heading, pace, braking, flapping, floor }: Flight, step: number) {
  const { grip, glide, brake, flap, weight, climb, sink, swoop, lift, ceiling, edge } = BIRD_FEEL

  bird.rise = Math.max(-sink, Math.min(climb, bird.rise + (flapping ? flap : -weight) * step))
  const was = bird.height
  bird.height = Math.min(ceiling, was + bird.rise * step)
  if (bird.height === ceiling) bird.rise = Math.min(bird.rise, 0)
  // Too low for what is here or coming: up, quickly but not at once.
  if (bird.height < floor) {
    bird.height = Math.min(floor, Math.max(bird.height, was) + lift * step)
    bird.rise = Math.max(bird.rise, 0)
  }

  let speed = Math.hypot(bird.vx, bird.vz)
  // Coasting it slows, but coming down it picks up speed again, if it was going anywhere.
  let coast = speed * Math.exp(-(braking ? brake : glide) * step)
  if (speed > 1 && bird.rise < 0 && !braking) coast += -bird.rise * swoop * step
  const asked = pace || coast
  const take = 1 - Math.exp(-grip * step)
  bird.vx += (-Math.sin(heading) * asked - bird.vx) * take
  bird.vz += (-Math.cos(heading) * asked - bird.vz) * take
  if (!pace) {
    // With nothing driving it, turning only changes which way it goes.
    speed = Math.hypot(bird.vx, bird.vz)
    const keep = speed > 1e-6 && coast >= 0.15 ? coast / speed : 0
    bird.vx *= keep
    bird.vz *= keep
  }

  // It is over everything, so only the edge of the map is in its way.
  if (offMap(bird.x + bird.vx * step, bird.z)) bird.vx *= -edge
  if (offMap(bird.x, bird.z + bird.vz * step)) bird.vz *= -edge
  if (!offMap(bird.x + bird.vx * step, bird.z + bird.vz * step)) {
    bird.x += bird.vx * step
    bird.z += bird.vz * step
  }
}
