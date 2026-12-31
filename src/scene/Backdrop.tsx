import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { createNatureSky } from '../lib/natureSky'

/** Half the height of the picture, for each unit away, that the hills are painted for. */
const PAINTED_FOR = 0.3

/** What the windows of the room look out on: open country, in sunlight or moonlight. */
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
        // By the whole view, as a photo may be only a part of it.
        sky.uniforms.uWide.value = Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov) / 2) / PAINTED_FOR
        sky.uniformsNeedUpdate = true
      }}
    />
  )
}
