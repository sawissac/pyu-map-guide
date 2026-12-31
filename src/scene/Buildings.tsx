import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { modelNumber } from '../lib/addedHouse'
import { createBuildingParts } from '../lib/buildingGeometry'
import { clayUniforms } from '../lib/clayMaterial'
import type { Culler } from '../lib/culling'
import { keepGrassOff } from '../lib/grass'
import { useBuildingMaterial } from './buildingMaterial'
import { CulledParts } from './CulledParts'

/** Height of the tallest building, the chapel with its steeple, in world units. */
const TALLEST = 10

type BuildingsProps = {
  culler: Culler
  selectedId: string | null
  /** Whether someone is out exploring. */
  roaming: boolean
}

export function Buildings({ culler, selectedId, roaming }: BuildingsProps) {
  const invalidate = useThree((state) => state.invalidate)
  const parts = useMemo(() => {
    const made = createBuildingParts()
    keepGrassOff(made.geometry)
    return made
  }, [])
  const material = useBuildingMaterial(roaming)

  useEffect(() => {
    clayUniforms.uSelected.value = modelNumber(selectedId)
    invalidate()
  }, [invalidate, selectedId])

  useEffect(() => () => parts.geometry.dispose(), [parts])

  return <CulledParts culler={culler} parts={parts} material={material} height={TALLEST} />
}
