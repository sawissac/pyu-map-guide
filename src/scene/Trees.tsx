import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useAddedPlots } from '../lib/campusData'
import { createClayMaterial } from '../lib/clayMaterial'
import { growth, type Culler } from '../lib/culling'
import { leavesShow, withLeaves } from '../lib/leafTexture'
import { campusPlanting } from '../lib/planting'
import { createTree, type Detail } from '../lib/treeModels'
import { CulledInstances } from './CulledInstances'
import { clearOf, groupByKind } from './planted'

/**
 * Height of the picture, in world units, from which the trees shrink, and at which they are gone. The whole campus takes
 * 200 on a very wide screen, more on most others, but only about 175 on some upright tablets.
 */
const SHRINK_FROM = 125
const GONE_AT = 170
/** Steps they shrink in. Too small to see, and the shadows are redrawn only once for each. */
const SHRINK_STEPS = 20
/** Height of the picture up to which trees are drawn with each model. Beyond the last, they get the lightest one. */
const NEAR_UP_TO = 36
const MID_UP_TO = 70
/** Ground that a tree needs beside a building that was added, in reference pixels. */
const ROOM = 10
/** Height of the tallest tree, in world units. */
const TREE_HEIGHT = 3.9

function detailFor(span: number, now: Detail): Detail {
  // While the map loads, all of them are drawn at once.
  if (span === 0) return 'far'
  // A little slack, so the models do not flip back and forth at a border.
  const slack = (detail: Detail) => (now === detail ? 1.05 : 1)
  if (span < NEAR_UP_TO * slack('near')) return 'near'
  if (span < MID_UP_TO * (now === 'far' ? 0.95 : 1)) return 'mid'
  return 'far'
}

export function Trees({ culler }: { culler: Culler }) {
  const plots = useAddedPlots()
  const groves = useMemo(() => groupByKind(campusPlanting().trees.filter(clearOf(plots, ROOM))), [plots])
  const shapes = useMemo(() => {
    const kinds = new Set(campusPlanting().trees.map(({ kind }) => kind))
    const all = (detail: Detail) => new Map([...kinds].map((kind) => [kind, createTree(kind, detail)]))
    return { near: all('near'), mid: all('mid'), far: all('far') }
  }, [])
  const materials = useMemo(() => {
    const clay = () => createClayMaterial({ vertexColors: true, roughness: 0.88, dent: 0.95 })
    return { plain: clay(), leafy: withLeaves(clay()) }
  }, [])
  const group = useRef<THREE.Group>(null)
  const grown = useRef(1)
  const [detail, setDetail] = useState<Detail>('far')
  const [leaves, setLeaves] = useState(true)

  useFrame(({ gl }) => {
    const next = detailFor(culler.span, detail)
    if (next !== detail) setDetail(next)
    const leafy = leavesShow(culler.span, leaves)
    if (leafy !== leaves) setLeaves(leafy)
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
      for (const level of Object.values(shapes)) for (const geometry of level.values()) geometry.dispose()
      materials.plain.dispose()
      materials.leafy.dispose()
    },
    [shapes, materials],
  )

  return (
    <group ref={group}>
      {groves.map(([kind, grove]) => (
        <CulledInstances
          key={`${kind} ${grove.length}`}
          culler={culler}
          geometry={shapes[detail].get(kind) as THREE.BufferGeometry}
          material={leaves ? materials.leafy : materials.plain}
          instances={grove}
          height={TREE_HEIGHT}
        />
      ))}
    </group>
  )
}
