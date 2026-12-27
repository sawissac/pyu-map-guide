import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createClayMaterial } from '../lib/clayMaterial'
import { parkedCars } from '../lib/groundPaint'
import { createCarGeometry } from '../lib/props'
import { toWorld } from '../lib/space'

const PAINT = ['#f2f1ec', '#d9dcdd', '#9fa8ad', '#c2452f', '#3d7f97', '#e0913f', '#5d6b72']

export function ParkedCars() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => createCarGeometry(), [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.42, dent: 0.5 }), [])
  const cars = useMemo(() => parkedCars(), [])

  useLayoutEffect(() => {
    const target = mesh.current
    if (!target) return
    const dummy = new THREE.Object3D()
    cars.forEach((car, i) => {
      const [x, z] = toWorld(car.at)
      dummy.position.set(x, 0.02, z)
      dummy.rotation.set(0, THREE.MathUtils.degToRad(-car.heading), 0)
      dummy.scale.setScalar(0.74)
      dummy.updateMatrix()
      target.setMatrixAt(i, dummy.matrix)
      target.setColorAt(i, new THREE.Color(PAINT[Math.floor(car.paint * PAINT.length)]))
    })
    target.instanceMatrix.needsUpdate = true
    if (target.instanceColor) target.instanceColor.needsUpdate = true
    target.computeBoundingSphere()
  }, [cars])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <instancedMesh ref={mesh} args={[geometry, material, cars.length]} castShadow receiveShadow />
}
