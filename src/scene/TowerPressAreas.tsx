import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { TOWER_HEIGHT, TOWER_SPOTS } from '../lib/towers'
import { PressArea } from './PressArea'

/** A mast is thin, and small from afar. What answers for it is wider and a little higher, in world units. */
const WIDTH = 6
const HEIGHT = TOWER_HEIGHT + 2

type TowerPressAreasProps = {
  onPress: (placeId: string) => void
  onHover: (placeId: string | null) => void
}

/** Lets the masts be pressed. */
export function TowerPressAreas({ onPress, onHover }: TowerPressAreasProps) {
  const material = useMemo(() => new THREE.MeshBasicMaterial(), [])
  const areas = useMemo(
    () => TOWER_SPOTS.map(({ placeId, x, z }) => ({ placeId, geometry: new THREE.BoxGeometry(WIDTH, HEIGHT, WIDTH).translate(x, HEIGHT / 2, z) })),
    [],
  )

  useEffect(
    () => () => {
      areas.forEach(({ geometry }) => geometry.dispose())
      material.dispose()
    },
    [areas, material],
  )

  return areas.map(({ placeId, geometry }) => (
    <PressArea key={placeId} id={placeId} geometry={geometry} material={material} onPress={onPress} onHover={onHover} />
  ))
}
