import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createClayMaterial } from '../lib/clayMaterial'
import { growth, type Culler } from '../lib/culling'
import { createMeadowParts } from '../lib/meadow'
import { CulledParts } from './CulledParts'

/** Height of the picture, in world units, from which the plants shrink, and at which they are gone. */
const SHRINK_FROM = 110
const GONE_AT = 160

/** Patches of grass with white and yellow flowers on the open lawn. */
export function Meadow({ culler }: { culler: Culler }) {
  const group = useRef<THREE.Group>(null)
  const parts = useMemo(() => createMeadowParts(), [])
  const material = useMemo(() => {
    const clay = createClayMaterial({ vertexColors: true, roughness: 0.8, dent: 0.2, glow: 0.04 })
    clay.side = THREE.DoubleSide
    return clay
  }, [])

  useFrame(() => {
    if (!group.current) return
    const size = growth(culler.span, SHRINK_FROM, GONE_AT)
    group.current.visible = size > 0
    group.current.scale.y = Math.max(size, 0.01)
  }, 0.6)

  useEffect(
    () => () => {
      parts.geometry.dispose()
      material.dispose()
    },
    [parts, material],
  )

  return (
    <group ref={group}>
      <CulledParts culler={culler} parts={parts} material={material} height={0.8} />
    </group>
  )
}
