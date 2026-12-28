import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { createClayMaterial } from '../lib/clayMaterial'
import { growth, type Culler } from '../lib/culling'
import { createFenceParts } from '../lib/fences'
import { CulledParts } from './CulledParts'

/** Height of the picture, in world units, from which the fences shrink, and at which they are gone. */
const SHRINK_FROM = 125
const GONE_AT = 160
/** Steps they shrink in. Too small to see, and the shadows are redrawn only once for each. */
const SHRINK_STEPS = 20
/** Height of the picture up to which the fences have pickets. Beyond that, they are too thin to see. */
const PICKETS_UP_TO = 62
/** Height of a fence, in world units. */
const HEIGHT = 0.5

/** Fences beside the avenue. */
export function Fences({ culler }: { culler: Culler }) {
  const group = useRef<THREE.Group>(null)
  const grown = useRef(1)
  const [detail, setDetail] = useState<'near' | 'far'>('far')
  const parts = useMemo(() => ({ near: createFenceParts('near'), far: createFenceParts('far') }), [])
  const material = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.88, dent: 0.3 }), [])

  useFrame(({ gl }) => {
    // A little slack, so the models do not flip back and forth at the border.
    const next = culler.span > 0 && culler.span < PICKETS_UP_TO * (detail === 'near' ? 1.05 : 1) ? 'near' : 'far'
    if (next !== detail) setDetail(next)
    const size = Math.round(growth(culler.span, SHRINK_FROM, GONE_AT) * SHRINK_STEPS) / SHRINK_STEPS
    if (!group.current || size === grown.current) return
    grown.current = size
    group.current.visible = size > 0
    group.current.scale.y = Math.max(size, 0.01)
    gl.shadowMap.needsUpdate = true
  }, 0.6)

  useEffect(
    () => () => {
      parts.near.geometry.dispose()
      parts.far.geometry.dispose()
      material.dispose()
    },
    [parts, material],
  )

  return (
    <group ref={group}>
      <CulledParts culler={culler} parts={parts[detail]} material={material} height={HEIGHT} />
    </group>
  )
}
