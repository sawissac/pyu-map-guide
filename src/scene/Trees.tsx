import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createClayMaterial } from '../lib/clayMaterial'
import { createTreeGeometries, scatterTrees, type TreeSpot } from '../lib/props'

const LEAF_COOL = new THREE.Color('#3f7a45')
const LEAF_WARM = new THREE.Color('#86a83f')
const LEAF_RUST = new THREE.Color('#e08a3c')

function leafColor(shade: number) {
  // A handful turn rust, to carry the warm accent into the greenery.
  if (shade > 0.965) return LEAF_RUST
  return LEAF_COOL.clone().lerp(LEAF_WARM, shade * 0.8)
}

function Grove({ geometry, spots }: { geometry: THREE.BufferGeometry; spots: TreeSpot[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.78, dent: 1.3 }), [])

  useLayoutEffect(() => {
    const target = mesh.current
    if (!target) return
    const dummy = new THREE.Object3D()
    spots.forEach((spot, i) => {
      dummy.position.set(spot.x, -0.02, spot.z)
      dummy.rotation.set(0, spot.turn, 0)
      dummy.scale.setScalar(spot.scale)
      dummy.updateMatrix()
      target.setMatrixAt(i, dummy.matrix)
      target.setColorAt(i, leafColor(spot.shade))
    })
    target.instanceMatrix.needsUpdate = true
    if (target.instanceColor) target.instanceColor.needsUpdate = true
    target.computeBoundingSphere()
  }, [spots])

  useEffect(() => () => material.dispose(), [material])

  return <instancedMesh ref={mesh} args={[geometry, material, spots.length]} castShadow receiveShadow />
}

export function Trees() {
  const geometries = useMemo(() => createTreeGeometries(), [])
  const groves = useMemo(() => {
    const spots = scatterTrees()
    return geometries.map((geometry, kind) => ({ geometry, spots: spots.filter((s) => s.kind === kind) }))
  }, [geometries])

  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries])

  return groves.map(({ geometry, spots }, kind) => <Grove key={kind} geometry={geometry} spots={spots} />)
}
