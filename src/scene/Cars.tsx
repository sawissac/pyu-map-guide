import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { bridgeHeight } from '../lib/bridges'
import { carSpots } from '../lib/character'
import { CAR_KINDS, carPaint, createCarGeometry, type CarDetail } from '../lib/carModels'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { sightOf, type Culler } from '../lib/culling'
import { closedRoads, usePartyKey } from '../lib/parties'
import { createDriveRoutes } from '../lib/props'
import { mulberry32 } from '../lib/space'
import { useCarDetail } from './detail'

const PAINT = ['#c9622a', '#d8d2c4', '#3c6f78', '#8d9698', '#c9622a', '#2f4a52']
const SPEED = 5.2
/** Thailand drives on the left. */
const LANE_OFFSET = 0.3

export function Cars({ culler }: { culler: Culler }) {
  const detail = useCarDetail(culler)
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])
  const shapes = useMemo(() => {
    const all = (wanted: CarDetail) => CAR_KINDS.map((kind) => createCarGeometry(kind, wanted))
    return { near: all('near'), far: all('far'), speck: all('speck') }
  }, [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.42, dent: 0.5 }), [])
  // Roads where a party is on are shut, and cars turn round before them.
  const shut = usePartyKey()
  const cars = useMemo(() => {
    const random = mulberry32(77)
    // The kinds take turns, and each car has its place among those of its kind.
    const slots = CAR_KINDS.map(() => 0)
    return createDriveRoutes(closedRoads()).flatMap((path, i) => {
      const kind = i % CAR_KINDS.length
      const [start, speed] = [random() * 2, SPEED * (0.7 + random() * 0.6)]
      return path ? [{ path, kind, slot: slots[kind]++, length: path.getLength(), start, speed }] : []
    })
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [shut])

  const paints = useMemo(() => cars.map(({ kind }, i) => new THREE.Color(carPaint(CAR_KINDS[kind], PAINT[i % PAINT.length]))), [cars])
  // Set before the first frame, so that the shader is built to take colours.
  useLayoutEffect(() => {
    cars.forEach(({ kind, slot }, i) => meshes.current[kind]?.setColorAt(slot, paints[i]))
  }, [cars, paints])

  const scratch = useMemo(() => ({ dummy: new THREE.Object3D(), at: new THREE.Vector3() }), [])

  useFrame(({ camera }) => {
    const { dummy, at } = scratch
    const seen = sightOf(camera)
    // Those in view fill the first places, and no others are drawn.
    const shown = CAR_KINDS.map(() => 0)
    cars.forEach((car, i) => {
      // Out along the road, then back, turning round where the map ends.
      const lap = (car.start + (clayUniforms.uStepTime.value * car.speed) / car.length) % 2
      const outbound = lap < 1
      const u = THREE.MathUtils.clamp(outbound ? lap : 2 - lap, 0.004, 0.996)
      car.path.getPointAt(u, at)
      const tangent = car.path.getTangentAt(u)
      if (!outbound) tangent.negate()
      const [x, z] = [at.x + tangent.z * LANE_OFFSET, at.z - tangent.x * LANE_OFFSET]
      carSpots[i * 2] = x
      carSpots[i * 2 + 1] = z
      // It drives on unseen, which the character needs to know, but is only posed and drawn in view.
      if (!seen(at.set(x, 0.4, z), 3)) return
      // Up and over the bridges, nose first.
      const climb = bridgeHeight(x + tangent.x * 0.3, z + tangent.z * 0.3) - bridgeHeight(x - tangent.x * 0.3, z - tangent.z * 0.3)
      // On its wheels, on the road or the deck of a bridge.
      dummy.position.set(x, 0.01 + bridgeHeight(x, z), z)
      dummy.rotation.set(0, Math.atan2(-tangent.z, tangent.x), Math.atan(climb / 0.6))
      dummy.scale.setScalar(0.74)
      dummy.updateMatrix()
      const place = shown[car.kind]++
      meshes.current[car.kind]?.setMatrixAt(place, dummy.matrix)
      meshes.current[car.kind]?.setColorAt(place, paints[i])
    })
    meshes.current.forEach((mesh, kind) => {
      if (!mesh) return
      mesh.count = shown[kind]
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }, 0.5)

  useEffect(
    () => () => {
      for (const geometry of Object.values(shapes).flat()) geometry.dispose()
      material.dispose()
    },
    [shapes, material],
  )

  return shapes[detail].map((geometry, kind) => (
    <instancedMesh
      key={CAR_KINDS[kind]}
      ref={(mesh) => {
        meshes.current[kind] = mesh
      }}
      args={[undefined, undefined, cars.filter((car) => car.kind === kind).length]}
      geometry={geometry}
      material={material}
      // From afar shadows are drawn less often, and would trail behind.
      castShadow={detail !== 'speck'}
      frustumCulled={false}
    />
  ))
}
