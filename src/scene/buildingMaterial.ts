import { useEffect, useMemo } from 'react'
import { createClayMaterial } from '../lib/clayMaterial'

/**
 * The clay of the buildings. Someone out exploring gets one that opens up where it hides them. That one is kept apart,
 * since a surface that may have holes takes longer to draw, and the map from above needs none.
 */
export function useBuildingMaterial(roaming: boolean) {
  const materials = useMemo(() => {
    const clay = { variant: 'building', vertexColors: true, roughness: 0.6 } as const
    return { whole: createClayMaterial(clay), opening: createClayMaterial({ ...clay, opens: true }) }
  }, [])
  useEffect(
    () => () => {
      materials.whole.dispose()
      materials.opening.dispose()
    },
    [materials],
  )
  return roaming ? materials.opening : materials.whole
}
