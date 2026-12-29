import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { LANDMARKS } from '../data/campus'
import type { MapPoint } from '../data/types'
import { useCampusData } from '../lib/campusData'
import { BUILDINGS } from '../lib/plainBuildings'
import { DRAG_LIMIT, SCALE, clipToMap, toWorld } from '../lib/space'

type BuildingPressAreasProps = {
  onPress: (id: string) => void
  /** The building the pointer is over, or null once it leaves. */
  onHover: (id: string | null) => void
}

type Area = { key: string; id: string; geometry: THREE.BufferGeometry }

/** A block of some height, in world units, over an outline on the map. */
function blockOver(outline: MapPoint[], depth: number) {
  const shape = new THREE.Shape(
    outline.map((p) => {
      const [x, z] = toWorld(p)
      return new THREE.Vector2(x, -z)
    }),
  )
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2)
}

const disposeOf = (areas: Area[]) => areas.forEach(({ geometry }) => geometry.dispose())

/**
 * Plain blocks standing where the campus buildings are. They are never drawn, and make finding the building
 * under the pointer far cheaper than testing the detailed model.
 */
export function BuildingPressAreas({ onPress, onHover }: BuildingPressAreasProps) {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), [])
  const { landmarks } = useCampusData()
  const areas = useMemo(
    (): Area[] =>
      LANDMARKS.flatMap((campus) =>
        BUILDINGS.filter((b) => campus.footprints.includes(b.id)).flatMap((wing) => {
          const footprint = clipToMap(wing.points)
          if (footprint.length < 3) return []
          return [{ key: wing.id, id: campus.id, geometry: blockOver(footprint, wing.height * SCALE + (wing.roof === 'tiered' ? 2.5 : 0.4)) }]
        }),
      ),
    [],
  )

  // The small ones that were added in the dashboard.
  const added = useMemo(() => landmarks.flatMap(({ id, plot }): Area[] => (plot ? [{ key: id, id, geometry: blockOver(plot.walls, plot.height * SCALE + 0.6) }] : [])), [landmarks])

  useEffect(() => () => disposeOf(areas), [areas])
  useEffect(() => () => disposeOf(added), [added])
  useEffect(() => () => material.dispose(), [material])

  return [...areas, ...added].map((area) => (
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
