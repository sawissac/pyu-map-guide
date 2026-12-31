import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CAR_KINDS, carKind, carPaint, createCarGeometry } from '../lib/carModels'
import { createClayMaterial } from '../lib/clayMaterial'
import type { Culler } from '../lib/culling'
import { parkedCars } from '../lib/groundPaint'
import { toWorld } from '../lib/space'
import { CulledInstances } from './CulledInstances'
import { useCarDetail } from './detail'

const PAINT = ['#f2f1ec', '#d9dcdd', '#9fa8ad', '#c2452f', '#3d7f97', '#e0913f', '#5d6b72']

export function ParkedCars({ culler }: { culler: Culler }) {
  const detail = useCarDetail(culler)
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.42, dent: 0.5 }), [])
  const fleets = useMemo(() => {
    const dummy = new THREE.Object3D()
    const cars = parkedCars().map((car) => {
      const [x, z] = toWorld(car.at)
      dummy.position.set(x, 0.02, z)
      dummy.rotation.set(0, THREE.MathUtils.degToRad(-car.heading), 0)
      dummy.scale.setScalar(0.74)
      dummy.updateMatrix()
      // Paint and kind both come from one number, scrambled for the kind so that they do not go together.
      const kind = carKind((car.paint * 7.31) % 1)
      return { kind, matrix: dummy.matrix.clone(), color: new THREE.Color(carPaint(kind, PAINT[Math.floor(car.paint * PAINT.length)])) }
    })
    return CAR_KINDS.map((kind) => ({
      kind,
      shapes: { near: createCarGeometry(kind, 'near'), far: createCarGeometry(kind, 'far'), speck: createCarGeometry(kind, 'speck') },
      instances: cars.filter((car) => car.kind === kind),
    }))
  }, [])

  useEffect(
    () => () => {
      for (const { shapes } of fleets) for (const shape of Object.values(shapes)) shape.dispose()
      material.dispose()
    },
    [fleets, material],
  )

  return fleets.map(({ kind, shapes, instances }) => (
    <CulledInstances key={kind} culler={culler} geometry={shapes[detail]} material={material} instances={instances} height={0.9} />
  ))
}
