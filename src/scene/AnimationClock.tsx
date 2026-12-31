import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { character } from '../lib/character'
import { clayUniforms } from '../lib/clayMaterial'
import { HANDHELD, MAX_FPS } from '../lib/frameRate'
import { isAsleep } from '../lib/idle'
import type { View } from './view'

const STEP = 1000 / MAX_FPS
/** Longest jump the set makes at once, in seconds. After a pause it carries on instead of leaping ahead. */
const LONGEST = 0.1
/** The map is redrawn this many times for each time its shadows are. They creep, so nobody sees the difference. */
const SHADOW_EVERY = 3
/** A handheld that nobody touches cools down by drawing fewer frames. The first touch brings them all back. */
const IDLE_STEP = 1000 / 20
const IDLE_AFTER = 10000
/** The same, out exploring and standing about. */
const REST_IDLE_AFTER = 2500
/** How long the set keeps moving in a window that is not in use, after the last touch, in milliseconds. */
const REST_AFTER = 3000
/** Frames drawn before the set may rest. Counted in frames, so a slow start still gets past the loading screen. */
const SETTLED = 8 * MAX_FPS
/** Signs that someone is at the map, even in a window without focus. */
const TOUCHES = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'resize', 'focus'] as const

/**
 * Draws every frame, never more than MAX_FPS a second. In a window that is not in use the set stands still, so a second
 * copy of the map costs nothing. The same goes for behind the idle screen. With `still` nothing moves by itself, so the
 * canvas draws on demand instead.
 */
export function AnimationClock({ view, still }: { view: View; still: boolean }) {
  const advance = useThree((state) => state.advance)
  const invalidate = useThree((state) => state.invalidate)
  const clock = useThree((state) => state.clock)
  const gl = useThree((state) => state.gl)

  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    if (still) {
      invalidate()
      return
    }

    let request = 0
    let due = 0
    let drawn = 0
    let last = performance.now()
    let awakeUntil = last
    let touched = last
    const wake = () => {
      awakeUntil = Math.max(awakeUntil, performance.now() + REST_AFTER)
    }
    const touch = () => {
      touched = performance.now()
      wake()
    }
    // The theme can change from outside, with the device's own.
    const themeWatch = new MutationObserver(wake)
    themeWatch.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    for (const sign of TOUCHES) window.addEventListener(sign, touch, { capture: true, passive: true })

    const tick = (now: number) => {
      request = requestAnimationFrame(tick)
      // The screen's own ticks are not quite even, so one may come a little early.
      // A touch ends an idle pause at once.
      if (now < due - 1 && !(view.idle && now - touched < STEP)) return
      // A picture on a timer is taken even if the window was left meanwhile.
      if (isAsleep() && !view.photo?.order) return
      if (document.hasFocus() || view.photo?.order) wake()
      else if (drawn > SETTLED && now > awakeUntil) return
      const quiet = now - touched
      view.idle = drawn > SETTLED && ((HANDHELD && quiet > IDLE_AFTER) || (character.resting && quiet > REST_IDLE_AFTER))
      due = Math.max(due + (view.idle ? IDLE_STEP : STEP), now)
      const passed = Math.min(Math.max(0, now - last) / 1000, LONGEST)
      last = now
      clayUniforms.uStepTime.value += passed
      // Shadows wait while the map is dragged, which halves the work of a frame that draws them.
      if (drawn % SHADOW_EVERY === 0 && !view.dragging) gl.shadowMap.needsUpdate = true
      drawn += 1
      advance(clock.elapsedTime + passed)
    }
    request = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(request)
      themeWatch.disconnect()
      for (const sign of TOUCHES) window.removeEventListener(sign, touch, { capture: true })
    }
  }, [advance, clock, gl, invalidate, still, view])

  return null
}
