import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { createClayMaterial } from '../lib/clayMaterial'
import type { Culler } from '../lib/culling'
import { parkedCars } from '../lib/groundPaint'
import { createCarGeometry } from '../lib/props'
import { toWorld } from '../lib/space'
import { CulledInstances } from './CulledInstances'

const PAINT = ['#f2f1ec', '#d9dcdd', '#9fa8ad', '#c2452f', '#3d7f97', '#e0913f', '#5d6b72']

export function ParkedCars({ culler }: { culler: Culler }) {
  const geometry = useMemo(() => createCarGeometry(), [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.42, dent: 0.5 }), [])
  const cars = useMemo(() => {
    const dummy = new THREE.Object3D()
    return parkedCars().map((car) => {
      const [x, z] = toWorld(car.at)
      dummy.position.set(x, 0.02, z)
      dummy.rotation.set(0, THREE.MathUtils.degToRad(-car.heading), 0)
      dummy.scale.setScalar(0.74)
      dummy.updateMatrix()
      return { matrix: dummy.matrix.clone(), color: new THREE.Color(PAINT[Math.floor(car.paint * PAINT.length)]) }
    })
  }, [])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <CulledInstances culler={culler} geometry={geometry} material={material} instances={cars} height={0.8} />
}
