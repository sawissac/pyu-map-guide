import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Landmark } from '../data/campus'
import { addedSign, createAddedHouse } from '../lib/addedHouse'
import type { AddedPlot } from '../lib/addedPlots'
import { useCampusData } from '../lib/campusData'
import type { Culler } from '../lib/culling'
import { useBuildingMaterial } from './buildingMaterial'
import { BuildingSigns } from './BuildingSigns'

type AddedBuildingProps = { landmark: Landmark; plot: AddedPlot; material: THREE.Material; culler: Culler }

function AddedBuilding({ landmark, plot, material, culler }: AddedBuildingProps) {
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)
  // By what it is made from, as the data is read anew now and then.
  const key = `${landmark.id} ${JSON.stringify(plot)}`
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => createAddedHouse(landmark, plot), [key])

  useEffect(() => {
    // Shadows are not drawn again by themselves while the map stands still.
    const redraw = () => {
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    redraw()
    return () => {
      geometry.dispose()
      redraw()
    }
  }, [geometry, gl, invalidate])

  const letters = landmark.codes?.[0]
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const signs = useMemo(() => [addedSign(landmark, plot)].filter((sign) => sign !== null), [key, letters])

  return (
    <>
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
      {signs.length > 0 && <BuildingSigns culler={culler} signs={signs} />}
    </>
  )
}

/** A small building for each that was added in the dashboard. One under construction shows its frame instead. */
export function AddedBuildings({ culler, roaming }: { culler: Culler; roaming: boolean }) {
  const { landmarks } = useCampusData()
  const material = useBuildingMaterial(roaming)
  return landmarks.map(
    (l) => l.plot && !l.underConstruction && <AddedBuilding key={l.id} landmark={l} plot={l.plot} material={material} culler={culler} />,
  )
}
