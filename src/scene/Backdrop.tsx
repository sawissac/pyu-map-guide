import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { createNatureSky } from '../lib/natureSky'

/** Half the height of the picture while exploring, for each unit away. The hills are painted for it. */
const EXPLORING = 0.3

/** What is behind the desk: open country, in sunlight or moonlight. */
export function Backdrop() {
  const plane = useMemo(() => new THREE.PlaneGeometry(2, 2), [])
  const sky = useMemo(() => createNatureSky(), [])

  useEffect(
    () => () => {
      plane.dispose()
      sky.dispose()
    },
    [plane, sky],
  )

  return (
    <mesh
      geometry={plane}
      material={sky}
      frustumCulled={false}
      // After everything solid, so that only what shows of it is painted.
      renderOrder={10}
      onBeforeRender={(_, scene, camera) => {
        // The pipeline says how bright a backdrop has to be for the lens.
        sky.uniforms.uBrightness.value = scene.backgroundIntensity
        sky.uniforms.uWide.value = 1 / camera.projectionMatrix.elements[5] / EXPLORING
        sky.uniformsNeedUpdate = true
      }}
    />
  )
}
