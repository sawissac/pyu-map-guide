import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { createClayMaterial } from '../lib/clayMaterial'
import { RIM, RIM_PIECES } from '../lib/rim'
import { SLAB_HEIGHT, mapOutline, toWorld } from '../lib/space'
import { isBare, type View } from './view'

function createSlab() {
  const outline = mapOutline().map((point) => {
    const [x, z] = toWorld(point)
    return new THREE.Vector2(x, -z)
  })
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(outline.reverse()), {
    depth: SLAB_HEIGHT - RIM * 2,
    bevelSize: RIM,
    bevelThickness: RIM,
    bevelOffset: -RIM,
    bevelSegments: RIM_PIECES,
    steps: 1,
  })
  geometry.rotateX(-Math.PI / 2).translate(0, RIM - SLAB_HEIGHT, 0)
  return toCreasedNormals(geometry, 0.7)
}

/** The slab the campus is modelled on. */
export function Ground({ view }: { /** Left out where there is no flat map. */ view?: View }) {
  const slab = useMemo(() => createSlab(), [])
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(() => createClayMaterial({ variant: 'ground', roughness: 0.74, dent: 0.42 }), [])

  useEffect(
    () => () => {
      slab.dispose()
      material.dispose()
    },
    [slab, material],
  )

  // Just behind the flat map, which lies at the same height and is drawn first. None of the ground is worked out then.
  useFrame(() => {
    // The Lite map has a sheet of its own around it, and frees what the ground takes.
    if (mesh.current) mesh.current.visible = !(view && isBare(view) && view.blankness === 1)
    material.polygonOffset = view !== undefined && isBare(view)
    material.polygonOffsetFactor = material.polygonOffsetUnits = material.polygonOffset ? 4 : 0
  }, -1)

  // Drawn after the rest, so that no work goes into ground that something stands on.
  return <mesh ref={mesh} geometry={slab} material={material} renderOrder={1} castShadow receiveShadow />
}
