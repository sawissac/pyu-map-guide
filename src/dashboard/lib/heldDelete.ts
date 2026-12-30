/** How long a delete can be undone, in ms. */
export const UNDO_MS = 7000

type Held = { run: () => Promise<void>; timer: number; left: number; since: number }

/** The delete that can still be undone. One at a time, as the next one makes it final. */
let held: Held | null = null
/** The ones being carried out, one after another. */
let line: Promise<void> = Promise.resolve()
let running = 0

const wait = (one: Held) => {
  one.since = Date.now()
  one.timer = window.setTimeout(() => void settle(), one.left)
}

/** Carries out the delete that is held, if any, without waiting any longer. Awaited before anything else is written, which could clash with what is only hidden. */
export function settle(): Promise<void> {
  if (held) {
    const { run, timer } = held
    window.clearTimeout(timer)
    held = null
    running += 1
    line = line.then(run).finally(() => {
      running -= 1
    })
  }
  return line
}

/** Holds a delete back for as long as it can be undone. `run` has to deal with its own errors. */
export function hold(run: () => Promise<void>): void {
  void settle()
  held = { run, timer: 0, left: UNDO_MS, since: 0 }
  wait(held)
}

/** Stops the clock, for somebody about to press Undo, and starts it again. */
export function pause(on: boolean): void {
  if (!held) return
  window.clearTimeout(held.timer)
  if (on) held.left = Math.max(0, held.left - (Date.now() - held.since))
  else wait(held)
}

/** Lets go of the delete that is held. False when it is too late. */
export function drop(): boolean {
  if (!held) return false
  window.clearTimeout(held.timer)
  held = null
  return true
}

/** Whether a delete has yet to reach the database. */
export const isDeleting = () => held !== null || running > 0
