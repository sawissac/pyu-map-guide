import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { createLampGeometry, createSportFieldGeometry } from '../lib/sportField'

/** Track, goals, hoops, nets and floodlights. What is painted on them is in GroundPaint. */
export function SportField() {
  const field = useMemo(() => createSportFieldGeometry(), [])
  const lamps = useMemo(() => createLampGeometry(), [])
  const clay = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.7, dent: 0.5 }), [])
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e8eef0', emissive: '#dcebff', roughness: 0.4 }), [])

  useFrame(() => {
    glass.emissiveIntensity = clayUniforms.uNight.value * (1 - clayUniforms.uLightsOut.value) * 7
  })

  useEffect(
    () => () => {
      field.dispose()
      lamps.dispose()
      clay.dispose()
      glass.dispose()
    },
    [field, lamps, clay, glass],
  )

  return (
    <>
      <mesh geometry={field} material={clay} castShadow receiveShadow />
      <mesh geometry={lamps} material={glass} />
    </>
  )
}
