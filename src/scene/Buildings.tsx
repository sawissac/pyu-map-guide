import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { LANDMARKS } from '../data/campus'
import { createBuildingParts } from '../lib/buildingGeometry'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import type { Culler } from '../lib/culling'
import { CulledParts } from './CulledParts'

/** Height of the tallest building, the chapel with its steeple, in world units. */
const TALLEST = 10

export function Buildings({ culler, selectedId }: { culler: Culler; selectedId: string | null }) {
  const invalidate = useThree((state) => state.invalidate)
  const parts = useMemo(() => createBuildingParts(), [])
  const material = useMemo(
    () => createClayMaterial({ variant: 'building', vertexColors: true, roughness: 0.6 }),
    [],
  )

  useEffect(() => {
    clayUniforms.uSelected.value = LANDMARKS.findIndex((b) => b.id === selectedId)
    invalidate()
  }, [invalidate, selectedId])

  useEffect(
    () => () => {
      parts.geometry.dispose()
      material.dispose()
    },
    [parts, material],
  )

  return <CulledParts culler={culler} parts={parts} material={material} height={TALLEST} />
}
