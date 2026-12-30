import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { createClayMaterial } from '../lib/clayMaterial'
import { SLAB_HEIGHT, mapOutline, toWorld } from '../lib/space'

const EDGE = 0.5

function createSlab() {
  const outline = mapOutline().map((point) => {
    const [x, z] = toWorld(point)
    return new THREE.Vector2(x, -z)
  })
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(outline.reverse()), {
    depth: SLAB_HEIGHT - EDGE * 2,
    bevelSize: EDGE,
    bevelThickness: EDGE,
    bevelOffset: -EDGE,
    bevelSegments: 3,
    steps: 1,
  })
  geometry.rotateX(-Math.PI / 2).translate(0, EDGE - SLAB_HEIGHT, 0)
  return toCreasedNormals(geometry, 0.7)
}

/** The slab the campus is modelled on. */
export function Ground() {
  const slab = useMemo(() => createSlab(), [])
  const material = useMemo(() => createClayMaterial({ variant: 'ground', roughness: 0.74, dent: 0.42 }), [])

  useEffect(
    () => () => {
      slab.dispose()
      material.dispose()
    },
    [slab, material],
  )

  // Drawn after the rest, so that no work goes into ground that something stands on.
  return <mesh geometry={slab} material={material} renderOrder={1} castShadow receiveShadow />
}
