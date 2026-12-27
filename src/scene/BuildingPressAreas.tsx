import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { LANDMARKS } from '../data/campus'
import { BUILDINGS } from '../lib/plainBuildings'
import { DRAG_LIMIT, SCALE, clipToMap, toWorld } from '../lib/space'

type BuildingPressAreasProps = {
  onPress: (id: string) => void
  /** The building the pointer is over, or null once it leaves. */
  onHover: (id: string | null) => void
}

/**
 * Plain blocks standing where the campus buildings are. They are never drawn, and make finding the building
 * under the pointer far cheaper than testing the detailed model.
 */
export function BuildingPressAreas({ onPress, onHover }: BuildingPressAreasProps) {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), [])
  const areas = useMemo(
    () =>
      LANDMARKS.flatMap((campus) =>
        BUILDINGS.filter((b) => campus.footprints.includes(b.id)).flatMap((wing) => {
          const footprint = clipToMap(wing.points)
          if (footprint.length < 3) return []
          const shape = new THREE.Shape(
            footprint.map((p) => {
              const [x, z] = toWorld(p)
              return new THREE.Vector2(x, -z)
            }),
          )
          const depth = wing.height * SCALE + (wing.roof === 'tiered' ? 2.5 : 0.4)
          const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
          geometry.rotateX(-Math.PI / 2)
          return [{ key: wing.id, id: campus.id, geometry }]
        }),
      ),
    [],
  )

  useEffect(
    () => () => {
      for (const area of areas) area.geometry.dispose()
      material.dispose()
    },
    [areas, material],
  )

  return areas.map((area) => (
    <mesh
      key={area.key}
      visible={false}
      geometry={area.geometry}
      material={material}
      onClick={(event) => {
        event.stopPropagation()
        if (event.delta <= DRAG_LIMIT) onPress(area.id)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        onHover(area.id)
      }}
      // Keeps the path behind the building from answering too.
      onPointerMove={(event) => event.stopPropagation()}
      onPointerOut={() => onHover(null)}
    />
  ))
}
