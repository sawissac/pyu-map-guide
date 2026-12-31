import { useEffect, useMemo } from 'react'
import { createClayMaterial } from '../lib/clayMaterial'
import { keepGrassOff } from '../lib/grass'
import { inTiles } from '../lib/parts'
import { createRoads } from '../lib/roadModels'

/** Side of the squares they are drawn in, in world units. */
const TILE = 50

/** The roads, lanes and footpaths of the 3D model. */
export function Roads() {
  const tiles = useMemo(() => {
    const made = createRoads()
    keepGrassOff(made)
    return inTiles(made, TILE)
  }, [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.9, dent: 0.2 }), [])

  useEffect(
    () => () => {
      for (const tile of tiles) tile.dispose()
      material.dispose()
    },
    [tiles, material],
  )

  return tiles.map((tile) => <mesh key={tile.uuid} geometry={tile} material={material} receiveShadow />)
}
