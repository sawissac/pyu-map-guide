import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Landmark } from '../data/campus'
import { useCampusData } from '../lib/campusData'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { createSite } from '../lib/construction'

/** How far a crane swings to either side of the building, in radians. */
const SWING = 0.7
/** How fast, in radians of its rhythm a second. */
const PACE = 0.16

function Site({ landmark, clay, order }: { landmark: Landmark; clay: THREE.Material; order: number }) {
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)
  const jib = useRef<THREE.Mesh>(null)
  // By what it is made from, as the data is read anew now and then.
  const key = `${landmark.id} ${landmark.at?.join() ?? ''} ${JSON.stringify(landmark.plot)}`
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const site = useMemo(() => createSite(landmark), [key])

  useEffect(() => {
    // Shadows are not drawn again by themselves while the map stands still.
    const redraw = () => {
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    redraw()
    return () => {
      site?.works.dispose()
      site?.crane?.jib.dispose()
      redraw()
    }
  }, [gl, invalidate, site])

  useFrame(() => {
    // Each at its own point of the swing.
    if (jib.current && site?.crane) jib.current.rotation.y = site.crane.heading + Math.sin(clayUniforms.uStepTime.value * PACE + order * 1.9) * SWING
  }, 0.5)

  if (!site) return null
  return (
    <>
      <mesh geometry={site.works} material={clay} castShadow receiveShadow />
      {site.crane && <mesh ref={jib} geometry={site.crane.jib} material={clay} position={site.crane.at} castShadow receiveShadow />}
    </>
  )
}

/** Scaffolding and a crane at every building that is under construction, hidden ones too. */
export function ConstructionSites() {
  const { landmarks, hiddenSites } = useCampusData()
  const clay = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.7, dent: 0.2 }), [])
  useEffect(() => () => clay.dispose(), [clay])
  return [...landmarks.filter((l) => l.underConstruction), ...hiddenSites].map((l, i) => <Site key={l.id} landmark={l} clay={clay} order={i} />)
}
