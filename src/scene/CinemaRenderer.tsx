import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CinemaPipeline } from '../lib/cinemaPipeline'
import { clayUniforms } from '../lib/clayMaterial'
import { HANDHELD } from '../lib/frameRate'
import { PHONE_WIDTH } from '../lib/space'
import type { View } from './view'

/** Takes over drawing from the Canvas and puts every frame through the lens and grade. */
export function CinemaRenderer({ view, plain }: { view: View; plain: boolean }) {
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)
  const dpr = useThree((state) => state.viewport.dpr)
  const invalidate = useThree((state) => state.invalidate)
  const pipeline = useMemo(() => new CinemaPipeline(gl), [gl])

  useEffect(() => {
    pipeline.setSize(size.width, size.height, dpr)
    invalidate()
  }, [pipeline, size, dpr, invalidate])

  useEffect(() => () => pipeline.dispose(), [pipeline])

  useFrame(({ scene, camera }, delta) => {
    pipeline.render(scene, camera as THREE.PerspectiveCamera, {
      lens: view.lens,
      focus: view.focus,
      zone: view.zone,
      zoneStrength: view.zoneStrength,
      lensBlur: view.lensBlur,
      delta,
      time: clayUniforms.uStepTime.value,
      plain,
      light: view.dragging && (HANDHELD || size.width <= PHONE_WIDTH),
    })
  }, 1)

  return null
}
