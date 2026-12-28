import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { FLAGPOLE } from '../data/campus'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { sightOf } from '../lib/culling'
import { createFlag, createPole } from '../lib/flagpole'
import { toWorld } from '../lib/space'

/** Direction the flag flies in, in degrees clockwise from east. Broadside to the opening camera. */
const WIND = 206

/** The Thai flag by the west pond. */
export function Flagpole() {
  const pole = useMemo(() => createPole(), [])
  const flag = useMemo(() => createFlag(), [])
  const steel = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.6, dent: 0.2 }), [])
  const cloth = useMemo(() => {
    const material = createClayMaterial({ vertexColors: true, roughness: 0.85, dent: 0.15 })
    material.side = THREE.DoubleSide
    return material
  }, [])
  const waved = useRef(0)

  const flies = useMemo(() => {
    const [x, z] = toWorld(FLAGPOLE)
    return new THREE.Vector3(x, 3, z)
  }, [])

  useFrame(({ camera }) => {
    const now = clayUniforms.uStepTime.value
    if (now === waved.current || !sightOf(camera)(flies, 5)) return
    waved.current = now
    flag.wave(now)
  }, 0.5)

  useEffect(
    () => () => {
      pole.dispose()
      flag.geometry.dispose()
      steel.dispose()
      cloth.dispose()
    },
    [pole, flag, steel, cloth],
  )

  const [x, z] = toWorld(FLAGPOLE)
  return (
    <group position={[x, 0, z]} rotation-y={-THREE.MathUtils.degToRad(WIND)}>
      <mesh geometry={pole} material={steel} castShadow receiveShadow />
      {/* Takes no shadow: thin cloth would only shade itself. */}
      <mesh geometry={flag.geometry} material={cloth} castShadow />
    </group>
  )
}
