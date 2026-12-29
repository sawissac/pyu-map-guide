import { useEffect, useMemo } from 'react'
import { createClayMaterial } from '../lib/clayMaterial'
import { createRoads } from '../lib/roadModels'

/** The roads, lanes and footpaths of the 3D model. */
export function Roads() {
  const geometry = useMemo(() => createRoads(), [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.9, dent: 0.2 }), [])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <mesh geometry={geometry} material={material} receiveShadow />
}
