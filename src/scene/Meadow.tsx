import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { createClayMaterial } from '../lib/clayMaterial'
import { createMeadowGeometry } from '../lib/meadow'

/** Patches of grass with white and yellow flowers on the open lawn. */
export function Meadow() {
  const geometry = useMemo(() => createMeadowGeometry(), [])
  const material = useMemo(() => {
    const clay = createClayMaterial({ vertexColors: true, roughness: 0.8, dent: 0.2, glow: 0.04 })
    clay.side = THREE.DoubleSide
    return clay
  }, [])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}
