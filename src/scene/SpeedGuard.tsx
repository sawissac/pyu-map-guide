import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { MAX_DPR, MAX_FPS } from '../lib/frameRate'

/** Slowest the animation may run before the picture gets coarser. */
const SLOWEST_FPS = MAX_FPS * 0.9
/** Steps from the sharpest picture to the lightest one, as pixels per CSS pixel. */
const STEPS = [MAX_DPR, 1.25, 1, 0.85]
/** Length of one measurement, in milliseconds. */
const SAMPLE = 1500
/** Shaders are still being built in the first seconds. */
const WARM_UP = 5000
/** A gap this long is a hidden tab or a one-off task, not a slow device. */
const PAUSE = 400

/** Trades sharpness for speed on slower devices, so motion keeps up with MAX_FPS. */
export function SpeedGuard() {
  const setDpr = useThree((state) => state.setDpr)
  const guard = useRef({ step: -1, from: 0, last: 0, frames: 0, slow: 0, before: 0, done: false })

  useFrame(() => {
    const g = guard.current
    if (g.done) return
    const now = performance.now()
    if (g.step < 0) {
      g.step = Math.max(0, STEPS.findIndex((dpr) => dpr <= window.devicePixelRatio))
      g.from = now + WARM_UP
    }
    const gap = now - g.last
    g.last = now
    // Browsers hold back a page behind another window. That says nothing about the device.
    if (gap > PAUSE || !document.hasFocus()) {
      g.from = Math.max(g.from, now + 1000)
      g.frames = 0
      g.slow = 0
    }
    if (now < g.from) return
    g.frames += 1
    if (now - g.from < SAMPLE) return

    const fps = ((g.frames - 1) * 1000) / (now - g.from)
    g.from = now
    g.frames = 1
    if (g.before > 0) {
      if (fps < g.before * 1.08) {
        // Coarser did not help: the screen itself is slow, as in a phone's low-power mode. Go back and leave it.
        g.step -= 1
        g.done = true
        setDpr(STEPS[g.step])
        return
      }
      g.before = 0
    }
    // Two slow samples in a row, so one busy moment does not count.
    g.slow = fps < SLOWEST_FPS ? g.slow + 1 : 0
    if (g.slow >= 2 && g.step < STEPS.length - 1) {
      g.before = fps
      g.slow = 0
      g.step += 1
      g.from = now + 500
      g.frames = 0
      setDpr(STEPS[g.step])
    }
  })

  return null
}
