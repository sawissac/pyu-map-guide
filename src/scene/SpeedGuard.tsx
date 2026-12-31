import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { HANDHELD, MAX_DPR, MAX_FPS } from '../lib/frameRate'
import type { View } from './view'

/** Slowest the animation may run before the picture gets coarser. */
const SLOWEST_FPS = MAX_FPS * 0.9
/** Steps from the sharpest picture to the lightest one, as shares of the sharpest. */
const STEPS = [1, 0.83, 0.68, 0.57]
/** Length of one measurement, in milliseconds. A handheld is more likely to be slow, so it finds out sooner. */
const SAMPLE = HANDHELD ? 1000 : 1500
/** Shaders are still being built in the first seconds. */
const WARM_UP = HANDHELD ? 3000 : 5000
/** A gap this long is a hidden tab or a one-off task, not a slow device. */
const PAUSE = 400

type SpeedGuardProps = {
  view: View
  /** Gets the sharpness to draw at, in pixels per CSS pixel. */
  onSharpness: (dpr: number) => void
}

/**
 * Trades sharpness for speed on slower devices, so motion keeps up with MAX_FPS. It keeps watching for as long as the
 * map is open, since a device slows down as it warms up.
 */
export function SpeedGuard({ view, onSharpness }: SpeedGuardProps) {
  const guard = useRef({ step: 0, from: 0, last: 0, frames: 0, slow: 0, before: 0, limit: SLOWEST_FPS })

  useFrame(() => {
    const g = guard.current
    const now = performance.now()
    if (g.from === 0) g.from = now + WARM_UP
    const gap = now - g.last
    g.last = now
    // Browsers hold back a page behind another window, and the map itself slows down while nobody touches it.
    // Neither says anything about the device, nor does the flat map about how it copes with the model, or the model with
    // its polygons.
    if (gap > PAUSE || view.idle || view.polygons || view.flatness > 0 || !document.hasFocus()) {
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
    const draw = (step: number) => {
      g.step = step
      g.from = now + 500
      g.frames = 0
      g.slow = 0
      onSharpness(Math.min(MAX_DPR, window.devicePixelRatio) * STEPS[step])
    }
    if (g.before > 0) {
      const helped = fps >= g.before * 1.08
      g.before = 0
      if (!helped) {
        // The screen itself may be slow, as in a phone's low-power mode. Go back, and only try again if it gets worse.
        g.limit = fps * 0.88
        draw(g.step - 1)
        return
      }
    }
    // Two slow samples in a row, so one busy moment does not count.
    g.slow = fps < g.limit ? g.slow + 1 : 0
    if (g.slow >= 2 && g.step < STEPS.length - 1) {
      g.before = fps
      draw(g.step + 1)
    }
  })

  return null
}
