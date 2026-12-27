import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { createCloudGeometry } from '../lib/props'

const CLOUDS = [
  { seed: 3, at: [-158, 20, -74], scale: 1.2, turn: 0.35 },
  { seed: 8, at: [-44, 25, -84], scale: 1.0, turn: -0.2 },
  { seed: 21, at: [168, 17, -6], scale: 1.1, turn: -0.4 },
] as const

const STRING_LENGTH = 160
const forward = new THREE.Vector3()

/** Clay clouds on visible strings: weather, as a prop department would make it. */
export function Clouds() {
  const group = useRef<THREE.Group>(null)
  const clouds = useMemo(() => CLOUDS.map((c) => ({ ...c, geometry: createCloudGeometry(c.seed) })), [])
  const material = useMemo(() => createClayMaterial({ color: '#fafaf7', roughness: 0.72, dent: 0.9, glow: 0.35 }), [])
  const thread = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9c3b6', roughness: 0.9 }), [])

  useFrame(({ camera }) => {
    if (!group.current) return
    // Winch the clouds out of shot as the camera climbs, so they never cover the map.
    camera.getWorldDirection(forward)
    const hoist = THREE.MathUtils.smoothstep(-forward.y, 0.72, 0.95)
    group.current.position.y = hoist * 170
    group.current.visible = hoist < 0.98
    const t = clayUniforms.uStepTime.value
    group.current.children.forEach((cloud, i) => {
      cloud.rotation.z = Math.sin(t * 0.5 + i * 1.7) * 0.025
      cloud.position.y = CLOUDS[i].at[1] + Math.sin(t * 0.4 + i * 2.3) * 0.5
    })
  })

  useEffect(
    () => () => {
      clouds.forEach((c) => c.geometry.dispose())
      material.dispose()
      thread.dispose()
    },
    [clouds, material, thread],
  )

  return (
    <group ref={group}>
      {clouds.map((cloud) => (
        <group key={cloud.seed} position={[...cloud.at]} rotation-y={cloud.turn} scale={cloud.scale}>
          <mesh geometry={cloud.geometry} material={material} receiveShadow />
          {[-3.4, 3.4].map((x) => (
            <mesh key={x} position={[x, STRING_LENGTH / 2 + 1, 0]} material={thread}>
              <cylinderGeometry args={[0.08, 0.08, STRING_LENGTH, 5]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}
