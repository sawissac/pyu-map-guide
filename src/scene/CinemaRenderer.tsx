import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CinemaPipeline, type FrameSettings } from '../lib/cinemaPipeline'
import { clayUniforms } from '../lib/clayMaterial'
import { HANDHELD } from '../lib/frameRate'
import { printOf } from '../lib/photo'
import { PHONE_WIDTH } from '../lib/space'
import { isBare, type PhotoView, type View } from './view'

/** What photo mode changes about a frame. The focus, the blur and the colours are all set by hand there. */
function photoSettings({ settings, focus, frame }: PhotoView, view: View, size: { width: number; height: number }): Partial<FrameSettings> {
  const spot = settings.blurMode === 'spot'
  return {
    // No shutter, so that aiming smears nothing.
    lens: { ...view.lens, shutter: 0, diffusion: settings.glow, tilt: settings.blurMode === 'miniature' ? 1 : 0 },
    focus,
    zone: spot ? { centre: new THREE.Vector2(focus.x, focus.z), axis: new THREE.Vector2(1, 0), half: new THREE.Vector2(settings.spot, settings.spot) } : null,
    zoneStrength: spot ? 1 : 0,
    print: printOf(settings),
    kept: new THREE.Vector4(
      frame.x / size.width,
      1 - (frame.y + frame.height) / size.height,
      Math.max(1, frame.width) / size.width,
      Math.max(1, frame.height) / size.height,
    ),
  }
}

/** Takes over drawing from the Canvas and puts every frame through the lens and grade. */
export function CinemaRenderer({ view, polygons }: { view: View; /** Whether to show what the model is built of. */ polygons: boolean }) {
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)
  const dpr = useThree((state) => state.viewport.dpr)
  const invalidate = useThree((state) => state.invalidate)
  const pipeline = useMemo(() => new CinemaPipeline(gl), [gl])

  useEffect(() => {
    pipeline.setSize(size.width, size.height, dpr)
    invalidate()
  }, [pipeline, size, dpr, invalidate])

  useEffect(() => invalidate(), [polygons, invalidate])

  useEffect(() => () => pipeline.dispose(), [pipeline])

  useFrame((state, delta) => {
    const { scene } = state
    const camera = state.camera as THREE.PerspectiveCamera
    const { photo } = view
    // A photo is of the campus, and the flat map is a drawing, which PaperMap draws the shapes of.
    view.polygons = polygons && !photo && view.flatness === 0
    const settings: FrameSettings = {
      lens: view.lens,
      focus: view.focus,
      zone: view.zone,
      zoneStrength: view.zoneStrength,
      lensBlur: view.lensBlur,
      delta,
      time: clayUniforms.uStepTime.value,
      plain: view.flatness,
      polygons: view.polygons,
      surroundings: view.surroundings,
      light: (view.dragging || view.moving) && (HANDHELD || size.width <= PHONE_WIDTH),
      ...(photo && photoSettings(photo, view, size)),
    }
    // A photo of the flat map can still have a blur and colours of its own.
    pipeline.setBare(isBare(view))
    pipeline.render(scene, camera, settings)
    // Where frames are only drawn on demand, the ones that make it sharp again have to be asked for.
    if (pipeline.sharpening) invalidate()
    if (!photo) return

    const { aim, order } = photo
    if (aim) {
      photo.aim = null
      aim.found(pipeline.worldAt(aim.at.x / size.width, 1 - aim.at.y / size.height))
    }
    if (order) {
      photo.order = null
      let picture: HTMLCanvasElement | null = null
      try {
        picture = pipeline.take(scene, camera, settings, { view: size, frame: photo.frame, longSide: order.longSide })
      } catch {
        // Out of memory, most likely. Whoever asked says so.
      }
      order.done(picture)
    }
  }, 1)

  return null
}
