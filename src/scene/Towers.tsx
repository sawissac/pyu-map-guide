import { useEffect, useMemo } from 'react'
import { createClayMaterial } from '../lib/clayMaterial'
import { createTowerGeometry } from '../lib/towers'

/** The masts that serve the campus, stood at the edge of the board on the side they are on. */
export function Towers() {
  const masts = useMemo(() => createTowerGeometry(), [])
  const clay = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.7, dent: 0.3 }), [])

  useEffect(
    () => () => {
      masts.dispose()
      clay.dispose()
    },
    [masts, clay],
  )

  return <mesh geometry={masts} material={clay} castShadow receiveShadow />
}
