import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useAddedPlots } from '../lib/campusData'
import { createBush } from '../lib/bushModels'
import type { PropDetail } from '../lib/clayShapes'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { growth, type Culler } from '../lib/culling'
import { leavesShow, withLeaves } from '../lib/leafTexture'
import { campusPlanting } from '../lib/planting'
import { createProp } from '../lib/propModels'
import { CulledInstances, type Instance } from './CulledInstances'
import { LampLight } from './LampLight'
import { clearOf, groupByKind } from './planted'

/** Height of the picture, in world units, from which bushes and props shrink, and at which they are gone. */
const SHRINK_FROM = 105
const GONE_AT = 140
/** Steps they shrink in. Too small to see, and the shadows are redrawn only once for each. */
const SHRINK_STEPS = 20
/** Height of the picture up to which they are drawn with the fine model. */
const NEAR_UP_TO = 34
/** Ground that they need beside a building that was added, in reference pixels. */
const ROOM = 5
/** Height of the tallest one, a street lamp, in world units. */
const HEIGHT = 1.8

type Part = 'clay' | 'leafy' | 'glass' | 'water'
type Piece = { key: string; part: Part; near: THREE.BufferGeometry; far: THREE.BufferGeometry; copies: Instance[] }

function createPieces(): Piece[] {
  const { bushes, props } = campusPlanting()
  return [
    ...groupByKind(bushes).map(([kind, copies]): Piece => ({
      key: `bush-${kind}`,
      part: 'leafy',
      near: createBush(kind, 'near'),
      far: createBush(kind, 'far'),
      copies,
    })),
    ...groupByKind(props).flatMap(([kind, copies]) => {
      const [near, far] = [createProp(kind, 'near'), createProp(kind, 'far')]
      return (['clay', 'glass', 'water'] as const).flatMap((part): Piece[] => {
        const [fine, light] = [near[part], far[part]]
        if (!fine || !light) return []
        return [{ key: `prop-${kind}-${part}`, part: kind === 'flowerbed' ? 'leafy' : part, near: fine, far: light, copies }]
      })
    }),
  ]
}

/** Bushes, benches, street lamps and the like. */
export function Garden({ culler }: { culler: Culler }) {
  const plots = useAddedPlots()
  const pieces = useMemo(() => createPieces(), [])
  const standing = useMemo(() => {
    const clear = clearOf(plots, ROOM)
    return pieces
      .map((piece) => ({ ...piece, copies: piece.copies.filter(({ matrix }) => clear({ x: matrix.elements[12], z: matrix.elements[14] })) }))
      .filter(({ copies }) => copies.length > 0)
  }, [pieces, plots])
  const materials = useMemo(
    () => ({
      clay: createClayMaterial({ vertexColors: true, roughness: 0.88, dent: 0.6 }),
      leafy: withLeaves(createClayMaterial({ vertexColors: true, roughness: 0.88, dent: 0.6 })),
      glass: new THREE.MeshStandardMaterial({ color: '#f6e6c4', emissive: '#ffc873', roughness: 0.4 }),
      water: new THREE.MeshStandardMaterial({ color: '#8fc4dc', roughness: 0.18, vertexColors: true }),
    }),
    [],
  )
  const group = useRef<THREE.Group>(null)
  const grown = useRef(1)
  const [detail, setDetail] = useState<PropDetail>('far')
  const [leaves, setLeaves] = useState(true)

  useFrame(({ gl }) => {
    materials.glass.emissiveIntensity = 0.15 + clayUniforms.uNight.value * 3.2
    // A little slack, so the models do not flip back and forth at the border.
    // While the map loads, the span is 0 and all of them are drawn at once.
    const next = culler.span > 0 && culler.span < NEAR_UP_TO * (detail === 'near' ? 1.05 : 1) ? 'near' : 'far'
    if (next !== detail) setDetail(next)
    const leafy = leavesShow(culler.span, leaves)
    if (leafy !== leaves) setLeaves(leafy)
    const size = Math.round(growth(culler.span, SHRINK_FROM, GONE_AT) * SHRINK_STEPS) / SHRINK_STEPS
    if (!group.current || size === grown.current) return
    grown.current = size
    group.current.visible = size > 0
    group.current.scale.y = Math.max(size, 0.01)
    // Shadows wait while the map is dragged, and would stay behind without what casts them.
    gl.shadowMap.needsUpdate = true
  }, 0.6)

  useEffect(
    () => () => {
      for (const { near, far } of pieces) {
        near.dispose()
        far.dispose()
      }
      for (const material of Object.values(materials)) material.dispose()
    },
    [pieces, materials],
  )

  return (
    <group ref={group}>
      {standing.map((piece) => (
        <CulledInstances
          key={`${piece.key} ${piece.copies.length}`}
          culler={culler}
          geometry={piece[detail]}
          material={materials[piece.part === 'leafy' && !leaves ? 'clay' : piece.part]}
          instances={piece.copies}
          height={HEIGHT}
        />
      ))}
      <LampLight room={ROOM} />
    </group>
  )
}
