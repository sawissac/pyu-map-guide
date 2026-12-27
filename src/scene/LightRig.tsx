import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Theme } from '../lib/theme'
import { clayUniforms } from '../lib/clayMaterial'
import { RIG_AZIMUTH } from '../lib/shots'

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

/** The sun swings to one side, back, then to the other, in this many seconds. */
const SUN_LAP = 260
const SUN_MIDDLE = RIG_AZIMUTH + 180 - 14
const SUN_SWING = 46
const SUN_LOW = 17
const SUN_CLIMB = 17
/** Seconds the light takes to change with the theme. */
const DUSK = 1.4

const KEY_DAY = new THREE.Color('#fff1de')
/** The desk lamp, which takes over from the window at night. */
const KEY_NIGHT = new THREE.Color('#ffc188')
const SUN_WARM = new THREE.Color('#ffa95c')
const SUN_HIGH = new THREE.Color('#ffd7a2')
const MOON = new THREE.Color('#8fb0ff')
const SKY_DAY = new THREE.Color('#cfe8f2')
const SKY_NIGHT = new THREE.Color('#6d8fc4')
const FLOOR_DAY = new THREE.Color('#b9ab86')
const FLOOR_NIGHT = new THREE.Color('#33343c')

/** The shadows' pattern of light and shade stays where it was built, however the sun moves. */
onDome(SUN_MIDDLE, SUN_LOW, 1, clayUniforms.uShaftDir.value)

const smooth = (t: number) => t * t * (3 - 2 * t)

type LightRigProps = { theme: Theme; /** No moving sun, and themes that change at once. */ still: boolean }

/**
 * Three lights, placed relative to the opening camera:
 * - key: 45 degrees to the side and 45 up. Window light by day, the desk lamp by night
 * - sun: low and behind the set, so shadows fall towards the lens. It moves, and turns into the moon at night
 * - fill: a bright sky with light bounced off the lawn, so shadows stay open and keep a cool tint
 */
export function LightRig({ theme, still }: LightRigProps) {
  const key = useRef<THREE.DirectionalLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.HemisphereLight>(null)
  /** How far into the night it is, before easing. */
  const night = useRef(theme === 'dark' ? 1 : 0)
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
    clayUniforms.uNight.value = n

    const lap = (clayUniforms.uStepTime.value / SUN_LAP) * Math.PI * 2
    const climb = 0.5 - 0.5 * Math.cos(lap * 2)
    if (sun.current) {
      onDome(SUN_MIDDLE + SUN_SWING * Math.sin(lap), SUN_LOW + SUN_CLIMB * climb, DISTANCE, sun.current.position)
      clayUniforms.uSunDir.value.copy(sun.current.position).normalize()
      sun.current.color.copy(SUN_WARM).lerp(SUN_HIGH, climb).lerp(MOON, n)
      sun.current.intensity = lerp(3.4, 0.75, n)
    }
    if (key.current) {
      key.current.color.copy(KEY_DAY).lerp(KEY_NIGHT, n)
      key.current.intensity = lerp(2.1, 0.62, n)
    }
    if (fill.current) {
      fill.current.color.copy(SKY_DAY).lerp(SKY_NIGHT, n)
      fill.current.groundColor.copy(FLOOR_DAY).lerp(FLOOR_NIGHT, n)
      fill.current.intensity = lerp(1.5, 0.62, n)
    }
  }, -1)

  const shadow = {
    'castShadow': true,
    'shadow-mapSize': [4096, 4096] as [number, number],
    'shadow-normalBias': 0.12,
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
