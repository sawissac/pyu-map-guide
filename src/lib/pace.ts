import { SWIFT_FPS } from './frameRate'

/** Frames in one measurement. */
const SAMPLE = 24
/** Longest a frame may take on average, as a share of its time. Slower than that it stutters, which is worse than 30 a second. */
const LATE = 1.25
/** A gap this long, in milliseconds, is where the map stood still or did a one-off task. */
const PAUSE = 100
/** How many measurements in a row have to be late. */
const TWICE = 2

/** How long something that lasts gets to settle before it is judged, in milliseconds. Going out exploring takes a moment to load. */
const SETTLES = 1000

/**
 * What the map is doing: moving over the model from nearby, from afar, over the flat map, or from one to the other,
 * standing still, out exploring, or in photo mode. Each is a different amount of work, so a device that is too slow for
 * one may do another.
 */
export type Sight = 'near' | 'far' | 'flat' | 'blend' | 'still' | 'explore' | 'photo'
const LASTING: readonly Sight[] = ['still', 'explore', 'photo']

const fresh = () => ({ last: 0, from: 0, frames: 0, time: 0, late: 0 })

/** Finds out whether the device keeps up with SWIFT_FPS. */
export class Pace {
  private readonly tries: Record<Sight, ReturnType<typeof fresh>> = {
    near: fresh(),
    far: fresh(),
    flat: fresh(),
    blend: fresh(),
    still: fresh(),
    explore: fresh(),
    photo: fresh(),
  }

  keepsUp(sight: Sight) {
    return this.tries[sight].late < TWICE
  }

  /** Told of every frame that is drawn at that pace. */
  drew(now: number, sight: Sight) {
    const at = this.tries[sight]
    const gap = now - at.last
    at.last = now
    if (gap > PAUSE && LASTING.includes(sight)) at.from = now + SETTLES
    if (gap > PAUSE || now < at.from) return
    at.frames += 1
    at.time += gap
    if (at.frames < SAMPLE) return
    at.late = at.time / at.frames > (1000 / SWIFT_FPS) * LATE ? at.late + 1 : 0
    at.frames = 0
    at.time = 0
  }
}
