import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { createClayMaterial } from '../lib/clayMaterial'
import { growth, type Culler } from '../lib/culling'
import { createTreeGeometries, scatterTrees } from '../lib/props'
import { CulledInstances, type Instance } from './CulledInstances'

const LEAF_COOL = new THREE.Color('#3f7a45')
const LEAF_WARM = new THREE.Color('#86a83f')
const LEAF_RUST = new THREE.Color('#e08a3c')

/**
 * Height of the picture, in world units, from which the trees shrink, and at which they are gone. The whole campus takes
 * 200 on a very wide screen, more on most others, but only about 175 on some upright tablets.
 */
const SHRINK_FROM = 125
const GONE_AT = 170
/** Steps they shrink in. Too small to see, and the shadows are redrawn only once for each. */
const SHRINK_STEPS = 20
/** Height of the picture from which trees are too small to tell a simpler model from the full one. */
const SIMPLE_FROM = 130
/** Height of a tree of size 1, in world units. */
const TREE_HEIGHT = 3.2

function leafColor(shade: number) {
  // A handful turn rust, to carry the warm accent into the greenery.
  if (shade > 0.965) return LEAF_RUST
  return LEAF_COOL.clone().lerp(LEAF_WARM, shade * 0.8)
}

function plantTrees() {
  const groves: Instance[][] = [[], []]
  const dummy = new THREE.Object3D()
  for (const spot of scatterTrees()) {
    dummy.position.set(spot.x, -0.02, spot.z)
    dummy.rotation.set(0, spot.turn, 0)
    dummy.scale.setScalar(spot.scale)
    dummy.updateMatrix()
    groves[spot.kind].push({ matrix: dummy.matrix.clone(), color: leafColor(spot.shade) })
  }
  return groves
}

export function Trees({ culler }: { culler: Culler }) {
  const full = useMemo(() => createTreeGeometries(2), [])
  const simple = useMemo(() => createTreeGeometries(1), [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.78, dent: 1.3 }), [])
  const groves = useMemo(() => plantTrees(), [])
  const group = useRef<THREE.Group>(null)
  const grown = useRef(1)
  const [far, setFar] = useState(false)

  useFrame(({ gl }) => {
    // A little slack, so the models do not flip back and forth at the border.
    if (far ? culler.span < SIMPLE_FROM * 0.94 : culler.span > SIMPLE_FROM) setFar(!far)
    const size = Math.round(growth(culler.span, SHRINK_FROM, GONE_AT) * SHRINK_STEPS) / SHRINK_STEPS
    if (!group.current || size === grown.current) return
    grown.current = size
    group.current.visible = size > 0
    group.current.scale.y = Math.max(size, 0.01)
    // Shadows wait while the map is dragged, and would stay behind without their trees.
    gl.shadowMap.needsUpdate = true
  }, 0.6)

  useEffect(
    () => () => {
      for (const geometry of [...full, ...simple]) geometry.dispose()
      material.dispose()
    },
    [full, simple, material],
  )

  const shapes = far ? simple : full
  return (
    <group ref={group}>
      {groves.map((grove, kind) => (
        <CulledInstances key={kind} culler={culler} geometry={shapes[kind]} material={material} instances={grove} height={TREE_HEIGHT * 1.24} />
      ))}
    </group>
  )
}
