import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { LANDMARKS } from '../data/campus'
import { createBuildingsGeometry } from '../lib/buildingGeometry'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'

export function Buildings({ selectedId }: { selectedId: string | null }) {
  const invalidate = useThree((state) => state.invalidate)
  const geometry = useMemo(() => createBuildingsGeometry(), [])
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
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}
