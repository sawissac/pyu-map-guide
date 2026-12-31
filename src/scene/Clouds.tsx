import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { frameCount } from '../lib/frameCount'
import { createCloudGeometry } from '../lib/props'
import type { View } from './view'

/** `from` is how gloomy it has to be for a cloud to come down from the ceiling. The first three are always there. */
const CLOUDS = [
  { seed: 3, at: [-158, 20, -74], scale: 1.2, turn: 0.35, from: 0 },
  { seed: 8, at: [-44, 25, -84], scale: 1.0, turn: -0.2, from: 0 },
  { seed: 21, at: [168, 17, -6], scale: 1.1, turn: -0.4, from: 0 },
  { seed: 5, at: [38, 30, -72], scale: 1.5, turn: 0.15, from: 0.1 },
  { seed: 12, at: [-112, 33, -34], scale: 1.4, turn: -0.3, from: 0.15 },
  { seed: 33, at: [104, 31, -44], scale: 1.6, turn: 0.3, from: 0.3 },
  { seed: 40, at: [-8, 37, -40], scale: 1.7, turn: -0.1, from: 0.4 },
  { seed: 17, at: [-150, 28, 22], scale: 1.4, turn: 0.5, from: 0.45 },
  { seed: 26, at: [132, 34, 36], scale: 1.5, turn: -0.25, from: 0.5 },
  { seed: 51, at: [58, 38, -8], scale: 1.4, turn: 0.4, from: 0.55 },
  { seed: 60, at: [-72, 39, 6], scale: 1.5, turn: 0.1, from: 0.6 },
] as const

/** Up to the ceiling. */
const STRING_LENGTH = 800
/** How far up a cloud is winched to be out of the picture. */
const AWAY = 170
/** How near a cloud may hang to where the camera looks, as a share of the picture's height, and in world units at least. */
const CLEARS = { share: 0.1, least: 12 }
const WHITE = new THREE.Color('#fafaf7')
const RAINY = new THREE.Color('#7d8890')
/** Share of its own colour a cloud gives off. */
const GLOW = 0.35

const forward = new THREE.Vector3()
const line = new THREE.Line3()
const spot = new THREE.Vector3()
const nearest = new THREE.Vector3()

/** Clay clouds on visible strings: weather, as a prop department would make it. More of them hang there on a cloudy day. */
export function Clouds({ view }: { view: View }) {
  const group = useRef<THREE.Group>(null)
  const clouds = useMemo(() => CLOUDS.map((c) => ({ ...c, geometry: createCloudGeometry(c.seed) })), [])
  const material = useMemo(() => createClayMaterial({ color: WHITE, roughness: 0.72, dent: 0.9, glow: GLOW }), [])
  const thread = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9c3b6', roughness: 0.9 }), [])

  useFrame(({ camera }) => {
    if (!group.current) return
    // Winch the clouds out of shot as the camera climbs, so they never cover the map.
    camera.getWorldDirection(forward)
    const hoist = THREE.MathUtils.smoothstep(-forward.y, 0.72, 0.95)
    group.current.position.y = hoist * AWAY
    group.current.visible = hoist < 0.98

    const gloom = clayUniforms.uGloom.value
    material.color.copy(WHITE).lerp(RAINY, gloom * 0.45 + clayUniforms.uRain.value * 0.45)
    material.emissive.copy(material.color).multiplyScalar(GLOW)

    const t = clayUniforms.uStepTime.value
    const clear = Math.max(CLEARS.least, frameCount.span * CLEARS.share)
    line.set(camera.position, view.focus)
    group.current.children.forEach((cloud, i) => {
      const { at, from, scale } = CLOUDS[i]
      let up = 0
      if (from > 0) {
        up = 1 - THREE.MathUtils.smoothstep(gloom, from - 0.08, from + 0.12)
        // Nor do they hang in front of what is looked at.
        line.closestPointToPoint(spot.fromArray(at), true, nearest)
        up = Math.max(up, 1 - THREE.MathUtils.smoothstep(spot.distanceTo(nearest), clear * scale, clear * scale * 1.6))
      }
      cloud.visible = up < 0.99
      cloud.rotation.z = Math.sin(t * 0.5 + i * 1.7) * 0.025
      cloud.position.y = at[1] + Math.sin(t * 0.4 + i * 2.3) * 0.5 + up * AWAY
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
