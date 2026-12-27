import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clayUniforms } from '../lib/clayMaterial'

/**
 * Soft wall behind the desk, bottom to top. Linear light values, worked back
 * through the film grade: by day they print as #f3f6f2, #e9f3f5 and #d9ebf4.
 */
const DAY = [
  [1.1517, 1.7322, 1.9898],
  [0.7866, 1.4201, 2.7579],
  [0.5337, 0.9781, 2.533],
]
const NIGHT = [
  [0.05, 0.078, 0.092],
  [0.028, 0.05, 0.066],
  [0.014, 0.026, 0.04],
]

/** Seamless background that follows the time of day. */
export function Backdrop() {
  const sweep = useMemo(() => {
    const texture = new THREE.DataTexture(new Uint16Array(DAY.length * 4), 1, DAY.length, THREE.RGBAFormat, THREE.HalfFloatType)
    texture.magFilter = THREE.LinearFilter
    texture.minFilter = THREE.LinearFilter
    return texture
  }, [])
  const painted = useRef(-1)
  useEffect(() => () => sweep.dispose(), [sweep])

  useFrame(() => {
    const night = clayUniforms.uNight.value
    if (night === painted.current) return
    painted.current = night
    const data = sweep.image.data as Uint16Array
    DAY.forEach((day, row) => {
      const colour = [...day.map((v, i) => THREE.MathUtils.lerp(v, NIGHT[row][i], night)), 1]
      data.set(colour.map((v) => THREE.DataUtils.toHalfFloat(v)), row * 4)
    })
    sweep.needsUpdate = true
  })

  return <primitive attach="background" object={sweep} />
}
