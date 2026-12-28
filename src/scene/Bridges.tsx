import { useEffect, useMemo } from 'react'
import { createBridges } from '../lib/bridges'
import { createClayMaterial } from '../lib/clayMaterial'

/** The bridges, wherever a road or a footpath crosses water. */
export function Bridges() {
  const geometry = useMemo(() => createBridges(), [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.85, dent: 0.3 }), [])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}
