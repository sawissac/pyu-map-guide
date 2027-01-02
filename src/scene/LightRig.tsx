import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { HANDHELD, MAX_FPS, PORTABLE } from '../lib/frameRate'
import type { Theme } from '../lib/theme'
import { buildingLightsOut } from '../lib/buildingLights'
import { clayUniforms } from '../lib/clayMaterial'
import { RIG_AZIMUTH } from '../lib/shots'
import type { View } from './view'

const { degToRad, lerp } = THREE.MathUtils

/** Position on a dome around the set. Azimuth 0 is due south, matching the camera. */
function onDome(azimuth: number, elevation: number, distance: number, target = new THREE.Vector3()) {
  const az = degToRad(azimuth)
  const el = degToRad(elevation)
  return target.set(
    Math.sin(az) * Math.cos(el) * distance,
    Math.sin(el) * distance,
    Math.cos(az) * Math.cos(el) * distance,
  )
}

const DISTANCE = 340
/** Half the width of the area that gets shadows. Covers the slab from any side. */
const SHADOW_REACH = 186
/** Detail of the shadows. Two of these are drawn again every few frames, which weighs on a handheld. */
const SHADOW_MAP = HANDHELD ? 2048 : 4096
/**
 * Least time between two drawings of shadows while the camera of a handheld moves, in milliseconds. Things come and go
 * with every frame then, and a shadow that is a little late is not seen, but a late frame is.
 */
const SHADOW_REST = 180
/** The same while it does not. Shadows gain nothing from the extra frames a handheld draws. A little under a frame, as those are not quite even. */
const SHADOW_LEAST = 900 / MAX_FPS

/** The sun swings to one side, back, then to the other, in this many seconds. */
const SUN_LAP = 260
const SUN_MIDDLE = RIG_AZIMUTH + 180 - 14
const SUN_SWING = 46
/** Golden hour: the sun never climbs far. */
const SUN_LOW = 15
const SUN_CLIMB = 8
/** How much higher the moon stands, in degrees. */
const MOON_LIFT = 16
/** Seconds the light takes to change with the theme. */
const DUSK = 1.4

const KEY_DAY = new THREE.Color('#fff0da')
/** Moonlight through the same window. The lit windows are the warm colour against it. */
const KEY_NIGHT = new THREE.Color('#d6e0f6')
const SUN_WARM = new THREE.Color('#ffb673')
const SUN_HIGH = new THREE.Color('#ffcf94')
const MOON = new THREE.Color('#aec5f0')
const SKY_DAY = new THREE.Color('#a3d2ee')
const SKY_NIGHT = new THREE.Color('#6589b2')
const FLOOR_DAY = new THREE.Color('#94886a')
const FLOOR_NIGHT = new THREE.Color('#384556')
/** Under clouds the light comes from the whole sky, nearly white and without a direction. In the cold it is pale. */
const OVERCAST = new THREE.Color('#dbe6ee')
const WINTER = new THREE.Color('#f1f4ff')

/** The shadows' pattern of light and shade stays where it was built, however the sun moves. */
onDome(SUN_MIDDLE, SUN_LOW, 1, clayUniforms.uShaftDir.value)

const smooth = (t: number) => t * t * (3 - 2 * t)

type LightRigProps = { view: View; theme: Theme; /** No moving sun, and themes that change at once. */ still: boolean }

/**
 * Three lights, placed relative to the opening camera:
 * - key: 45 degrees to the side and 45 up, as in a Rembrandt portrait. Window light by day, moonlight by night
 * - sun: low and behind the set, so it draws a warm rim and shadows fall towards the lens. It moves, and turns
 *   into a second, colder side of the moon at night, higher up so it lands on the roofs
 * - fill: a blue sky, so shadows are cool against the golden sun but never dark
 */
export function LightRig({ view, theme, still }: LightRigProps) {
  const key = useRef<THREE.DirectionalLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.HemisphereLight>(null)
  /** How far into the night it is, before easing. */
  const night = useRef(theme === 'dark' ? 1 : 0)
  /** Which light drew its shadows last and when, and how many of the two have yet to learn of something that came or went. */
  const shade = useRef({ turn: 0, at: 0, owed: 0 })
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)

  useLayoutEffect(() => {
    if (key.current) onDome(RIG_AZIMUTH - 45, 45, DISTANCE, key.current.position)
    for (const light of [key.current, sun.current]) {
      if (!light) continue
      const { camera } = light.shadow
      camera.left = camera.bottom = -SHADOW_REACH
      camera.right = camera.top = SHADOW_REACH
      camera.near = 100
      camera.far = 620
      camera.updateProjectionMatrix()
    }
  }, [])

  useEffect(() => invalidate(), [invalidate, theme])

  useFrame((_, delta) => {
    const goal = theme === 'dark' ? 1 : 0
    if (night.current !== goal) {
      const step = still ? 1 : Math.min(delta, 1 / 24) / DUSK
      night.current = goal > night.current ? Math.min(goal, night.current + step) : Math.max(goal, night.current - step)
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    const n = smooth(night.current)
    const gloom = clayUniforms.uGloom.value
    const cold = clayUniforms.uCold.value * (1 - n)
    clayUniforms.uNight.value = n
    // Asked every frame, so a map left open goes dark when the hour comes.
    clayUniforms.uLightsOut.value = buildingLightsOut() ? 1 : 0

    const lap = (clayUniforms.uStepTime.value / SUN_LAP) * Math.PI * 2
    const climb = 0.5 - 0.5 * Math.cos(lap * 2)
    if (sun.current) {
      onDome(SUN_MIDDLE + SUN_SWING * Math.sin(lap), SUN_LOW + SUN_CLIMB * climb + MOON_LIFT * n, DISTANCE, sun.current.position)
      clayUniforms.uSunDir.value.copy(sun.current.position).normalize()
      sun.current.color.copy(SUN_WARM).lerp(SUN_HIGH, climb).lerp(WINTER, cold * 0.55).lerp(MOON, n).lerp(OVERCAST, gloom * (1 - n))
      sun.current.intensity = lerp(2.5, 1.35, n) * (1 - lerp(0.95, 0.65, n) * gloom)
    }
    if (key.current) {
      key.current.color.copy(KEY_DAY).lerp(WINTER, cold * 0.8).lerp(KEY_NIGHT, n).lerp(OVERCAST, gloom * (1 - n))
      key.current.intensity = lerp(1.7, 0.95, n) * (1 - 0.25 * gloom)
    }
    if (fill.current) {
      fill.current.color.copy(SKY_DAY).lerp(SKY_NIGHT, n).lerp(OVERCAST, gloom * 0.8 * (1 - n))
      fill.current.groundColor.copy(FLOOR_DAY).lerp(FLOOR_NIGHT, n)
      fill.current.intensity = lerp(1.1, 0.5, n) * (1 + 0.45 * gloom)
    }
  }, -1)

  // Right before the frame is drawn. The two lights take turns, as drawing both at once makes for one long frame among
  // short ones. Only at first, and where frames are few, do they not.
  useFrame(() => {
    const lights = [key.current, sun.current]
    const s = shade.current
    if (view.freed) {
      // There is nothing to cast one. Both are drawn anew as soon as there is.
      gl.shadowMap.needsUpdate = false
      return
    }
    if (gl.shadowMap.needsUpdate) s.owed = lights.length
    const now = performance.now()
    // At first, and after the Lite map, they have none yet. Those cannot wait.
    const missing = lights.some((light) => !light?.shadow.map)
    const wait = !missing && PORTABLE && !still && now - s.at < (view.moving ? SHADOW_REST : SHADOW_LEAST)
    gl.shadowMap.needsUpdate = !wait && (missing || s.owed > 0 || view.shadowDue)
    if (!gl.shadowMap.needsUpdate) return
    const both = still || missing
    view.shadowDue = false
    s.turn = 1 - s.turn
    s.at = now
    s.owed = both ? 0 : Math.max(0, s.owed - 1)
    lights.forEach((light, i) => {
      if (light) light.shadow.autoUpdate = both || i === s.turn
    })
  }, 0.9)

  const shadow = {
    'castShadow': true,
    'shadow-mapSize': [SHADOW_MAP, SHADOW_MAP] as [number, number],
    'shadow-normalBias': HANDHELD ? 0.2 : 0.12,
    'shadow-bias': -0.0006,
    'shadow-radius': 2.2,
  }
  return (
    <>
      <directionalLight ref={key} {...shadow} />
      <directionalLight ref={sun} {...shadow} />
      <hemisphereLight ref={fill} />
    </>
  )
}
