import { useEffect, useMemo } from 'react'
import { createBridges, createPiles } from '../lib/bridges'
import { createClayMaterial } from '../lib/clayMaterial'

/** The bridges, wherever a road or a footpath crosses water. */
export function Bridges() {
  const [bridges, piles] = useMemo(() => [createBridges(), createPiles()], [])
  const [clay, sunk] = useMemo(() => {
    const wood = { vertexColors: true, roughness: 0.85, dent: 0.3 }
    return [createClayMaterial(wood), createClayMaterial({ ...wood, variant: 'sunk' })]
  }, [])

  useEffect(
    () => () => {
      for (const part of [bridges, piles, clay, sunk]) part.dispose()
    },
    [bridges, piles, clay, sunk],
  )

  return (
    <>
      <mesh geometry={bridges} material={clay} castShadow receiveShadow />
      <mesh geometry={piles} material={sunk} />
    </>
  )
}
