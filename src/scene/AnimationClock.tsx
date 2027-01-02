import { useThree } from '@react-three/fiber'
import { useEffect, useEffectEvent } from 'react'
import { Matrix4 } from 'three'
import { character } from '../lib/character'
import { clayUniforms } from '../lib/clayMaterial'
import { frameCount } from '../lib/frameCount'
import { MAX_FPS, PORTABLE, SWIFT_FPS } from '../lib/frameRate'
import { isAsleep } from '../lib/idle'
import { Pace, type Sight } from '../lib/pace'
import type { View } from './view'

const STEP = 1000 / MAX_FPS
const SWIFT_STEP = 1000 / SWIFT_FPS
/** Longest jump the set makes at once, in seconds. After a pause it carries on instead of leaping ahead. */
const LONGEST = 0.1
/** Least time between two drawings of shadows, in milliseconds. The lights take turns, and shadows creep, so nobody sees it. */
const SHADOW_STEP = 60
/** Height of the picture, in world units, from which the map counts as seen from afar. */
const AFAR = 130
/** That time on a handheld from there on. Whatever moves is a dot then, and shadows creep by less than a pixel. */
const SHADOW_STEP_AFAR = 160
/** How long the camera counts as moving after its last move, in milliseconds. */
const MOVING = 120
/** The least turn that counts as a move, and as a share of how far off it is, the least step. Both are about a pixel. */
const LEAST_MOVE = 0.001
/** A handheld that nobody touches cools down by drawing fewer frames. The first touch brings them all back. */
const IDLE_STEP = 1000 / 20
const IDLE_AFTER = 10000
/** The same, out exploring and standing about. */
const REST_IDLE_AFTER = 2500
/**
 * The flat map has nothing on it that moves by itself, but for the light along a route. Once the camera and the hand have
 * been still this long, it is only drawn once in a while.
 */
const LAID_AFTER = 1500
const LAID_STEP = 1000
/** How long the set keeps moving in a window that is not in use, after the last touch, in milliseconds. */
const REST_AFTER = 3000
/** Frames drawn before the set may rest. Counted in frames, so a slow start still gets past the loading screen. */
const SETTLED = 8 * MAX_FPS
/** Signs that someone is at the map, even in a window without focus. */
const TOUCHES = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'resize', 'focus'] as const

/** Whether a camera has gone from one pose to another, and not just crept as it comes to rest. */
function hasMoved({ elements: from }: Matrix4, { elements: to }: Matrix4, distance: number) {
  return to.some((value, i) => Math.abs(value - from[i]) > LEAST_MOVE * (i < 12 ? 1 : distance))
}

/**
 * Draws every frame, never more than MAX_FPS a second, or SWIFT_FPS on a tablet or phone that keeps up. The flat map is
 * so little work that a computer draws it as often as its screen shows one, for as long as it moves. In a window that
 * is not in use the set stands still, so a second copy of the map costs nothing. The same goes for behind the idle
 * screen. With `still` nothing moves by itself, so the canvas draws on demand instead.
 */
export function AnimationClock({ view, still, routed }: { view: View; still: boolean; /** Whether a route shows. */ routed: boolean }) {
  const advance = useThree((state) => state.advance)
  const invalidate = useThree((state) => state.invalidate)
  const clock = useThree((state) => state.clock)
  const gl = useThree((state) => state.gl)
  const get = useThree((state) => state.get)
  const isRouted = useEffectEvent(() => routed)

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
    let moved = last
    let shadeFrom = 0
    const pose = new Matrix4()
    const pace = new Pace()
    const wake = () => {
      awakeUntil = Math.max(awakeUntil, performance.now() + REST_AFTER)
    }
    const touch = () => {
      touched = performance.now()
      wake()
    }
    // The light fades from one theme to the other, which takes a while.
    const themeWatch = new MutationObserver(touch)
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
      const laid = view.flatness === 1 && !view.photo && !isRouted() && Math.min(quiet, now - moved) > LAID_AFTER
      // A thumb that holds the joystick still gives no sign, but is no reason to slow down.
      const left = quiet > IDLE_AFTER && (character.rider === null || character.paused)
      view.idle = drawn > SETTLED && (laid || (PORTABLE && left) || (character.resting && quiet > REST_IDLE_AFTER))
      const afar = frameCount.span > AFAR
      const flat = view.flatness === 1
      const over: Sight = flat ? 'flat' : view.flatness > 0 ? 'blend' : afar ? 'far' : 'near'
      view.moving = !view.photo && character.rider === null && now - moved < MOVING
      const sight: Sight = view.photo ? 'photo' : character.rider !== null ? 'explore' : view.moving ? over : 'still'
      // A map that keeps up with the screen is what feels smooth. The first seconds go to loading, and say nothing about
      // how fast the device is.
      const quick = PORTABLE ? view.moving || drawn > SETTLED : sight === 'flat'
      const swift = quick && !view.idle && !view.polygons && pace.keepsUp(sight)
      if (swift) pace.drew(now, sight)
      due = Math.max(due + (view.idle ? (laid ? LAID_STEP : IDLE_STEP) : swift ? (PORTABLE ? SWIFT_STEP : 0) : STEP), now)
      const passed = Math.min(Math.max(0, now - last) / 1000, LONGEST)
      last = now
      clayUniforms.uStepTime.value += passed
      // Shadows wait while the map is dragged, which halves the work of a frame that draws them.
      // On the flat map there is next to nothing that casts one.
      if (now >= shadeFrom && !view.dragging && (view.flatness < 1 || view.idle)) {
        view.shadowDue = true
        shadeFrom = now + (PORTABLE && afar ? SHADOW_STEP_AFAR : SHADOW_STEP)
      }
      drawn += 1
      advance(clock.elapsedTime + passed)
      const { matrixWorld, position } = get().camera
      if (hasMoved(pose, matrixWorld, position.distanceTo(view.focus))) {
        pose.copy(matrixWorld)
        moved = now
      }
    }
    request = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(request)
      themeWatch.disconnect()
      for (const sign of TOUCHES) window.removeEventListener(sign, touch, { capture: true })
    }
  }, [advance, clock, get, gl, invalidate, still, view])

  return null
}
