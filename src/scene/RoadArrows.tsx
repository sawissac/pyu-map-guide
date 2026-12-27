import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ROAD_ARROWS } from '../data/groundMarks'
import { toWorld } from '../lib/space'

const OUTLINE: [number, number][] = [
  [-1, 0.13], [0.15, 0.13], [0.15, 0.46], [1, 0], [0.15, -0.46], [0.15, -0.13], [-1, -0.13],
]

/** Every arrow in one geometry, already in place, so none can be drawn before it is positioned. */
function createArrows(): THREE.BufferGeometry {
  const shape = new THREE.Shape(OUTLINE.map(([x, y]) => new THREE.Vector2(x, y)))
  const flat = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)
  const placed = ROAD_ARROWS.map(({ at, heading }) => {
    const [x, z] = toWorld(at)
    return flat.clone().rotateY(THREE.MathUtils.degToRad(-heading)).translate(x, 0.05, z)
  })
  const arrows = mergeGeometries(placed)
  for (const part of [flat, ...placed]) part.dispose()
  return arrows
}

/** One-way arrows, painted flat on the roads. */
export function RoadArrows() {
  const geometry = useMemo(() => createArrows(), [])

  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial color="#3d5560" roughness={0.8} />
    </mesh>
  )
}
