import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { clayUniforms } from '../lib/clayMaterial'
import { atmosphereOf, useSeason, useWeather } from '../lib/weather'

/** Seconds a change of weather takes. */
const TURNS_IN = 4
/** The same for the ground to get wet, or to dry. */
const SOAKS_IN = 9

type WeatherProps = {
  /** Until the loading screen lifts, the weather is there at once. */
  revealed: boolean
  still: boolean
}

/** Brings the weather at the campus, or the season picked under More, over the set. Everything that shows it follows the uniforms written here. */
export function Weather({ revealed, still }: WeatherProps) {
  const weather = useWeather()
  const season = useSeason()
  const goal = useRef(atmosphereOf(weather, season))
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    goal.current = atmosphereOf(weather, season)
    invalidate()
  }, [invalidate, season, weather])

  useFrame((_, delta) => {
    const { gloom, rain, cold, mist, slant } = goal.current
    const { uGloom, uRain, uCold, uMist, uSlant, uWet } = clayUniforms
    const step = Math.min(delta, 1 / 10)
    const ease = (uniform: { value: number }, to: number, seconds: number) => {
      if (uniform.value === to) return
      const most = still || !revealed ? 1 : step / seconds
      uniform.value += THREE.MathUtils.clamp(to - uniform.value, -most, most)
      invalidate()
    }
    ease(uGloom, gloom, TURNS_IN)
    ease(uRain, rain, TURNS_IN)
    ease(uCold, cold, TURNS_IN)
    ease(uMist, mist, TURNS_IN)
    ease(uSlant, slant, TURNS_IN)
    ease(uWet, rain > 0 ? 0.6 + 0.4 * rain : 0, SOAKS_IN)
  }, -2)

  return null
}
