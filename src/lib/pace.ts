import { SWIFT_FPS } from './frameRate'

/** Frames in one measurement. */
const SAMPLE = 24
/** Longest a frame may take on average, as a share of its time. Slower than that it stutters, which is worse than 30 a second. */
const LATE = 1.25
/** A gap this long, in milliseconds, is where the map stood still or did a one-off task. */
const PAUSE = 100
/** How many measurements in a row have to be late. */
const TWICE = 2

/** Finds out whether the device keeps up with SWIFT_FPS, for the model and for the flat map, which is far less work. */
export class Pace {
  private readonly tries = {
    model: { last: 0, frames: 0, time: 0, late: 0 },
    flat: { last: 0, frames: 0, time: 0, late: 0 },
  }

  keepsUp(flat: boolean) {
    return this.tries[flat ? 'flat' : 'model'].late < TWICE
  }

  /** Told of every frame that is drawn at that pace. */
  drew(now: number, flat: boolean) {
    const at = this.tries[flat ? 'flat' : 'model']
    const gap = now - at.last
    at.last = now
    if (gap > PAUSE) return
    at.frames += 1
    at.time += gap
    if (at.frames < SAMPLE) return
    at.late = at.time / at.frames > (1000 / SWIFT_FPS) * LATE ? at.late + 1 : 0
    at.frames = 0
    at.time = 0
  }
}
