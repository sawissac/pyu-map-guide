import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { createCarGeometry, createDriveRoutes } from '../lib/props'
import { mulberry32 } from '../lib/space'

const PAINT = ['#c9622a', '#d8d2c4', '#3c6f78', '#8d9698', '#c9622a', '#2f4a52']
const SPEED = 5.2
/** Thailand drives on the left. */
const LANE_OFFSET = 0.3

export function Cars() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => createCarGeometry(), [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.42, dent: 0.5 }), [])
  const cars = useMemo(() => {
    const random = mulberry32(77)
    return createDriveRoutes().map((path) => ({
      path,
      length: path.getLength(),
      start: random() * 2,
      speed: SPEED * (0.7 + random() * 0.6),
    }))
  }, [])

  useLayoutEffect(() => {
    cars.forEach((_, i) => mesh.current?.setColorAt(i, new THREE.Color(PAINT[i % PAINT.length])))
  }, [cars])

  const scratch = useMemo(() => ({ dummy: new THREE.Object3D(), at: new THREE.Vector3() }), [])

  useFrame(() => {
    const target = mesh.current
    if (!target) return
    const { dummy, at } = scratch
    cars.forEach((car, i) => {
      // Out along the road, then back, turning round where the map ends.
      const lap = (car.start + (clayUniforms.uStepTime.value * car.speed) / car.length) % 2
      const outbound = lap < 1
      const u = THREE.MathUtils.clamp(outbound ? lap : 2 - lap, 0.004, 0.996)
      car.path.getPointAt(u, at)
      const tangent = car.path.getTangentAt(u)
      if (!outbound) tangent.negate()
      dummy.position.set(at.x + tangent.z * LANE_OFFSET, -0.24, at.z - tangent.x * LANE_OFFSET)
      dummy.rotation.set(0, Math.atan2(-tangent.z, tangent.x), 0)
      dummy.scale.setScalar(0.74)
      dummy.updateMatrix()
      target.setMatrixAt(i, dummy.matrix)
    })
    target.instanceMatrix.needsUpdate = true
  })

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return (
    <instancedMesh ref={mesh} args={[geometry, material, cars.length]} castShadow frustumCulled={false} />
  )
}
