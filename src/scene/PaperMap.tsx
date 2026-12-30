import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Landmark } from '../data/campus'
import { useCampusData } from '../lib/campusData'
import { createPaperMap } from '../lib/paperMap'
import { WORLD_D, WORLD_W } from '../lib/space'
import type { Theme } from '../lib/theme'
import type { View } from './view'

/** The sheet lies just clear of the slab under it. */
const LIFT = 0.02
/** Typeface of the names on it. */
const FONT = '600 16px "Anuphan Variable"'
/** How long a drawing that nobody looks at waits before it is made again, in milliseconds. The light changes meanwhile. */
const LATER = 2500
/** Drawn after all that stands on the board, and before the route. */
const ORDER = 1
/** As good as nothing, yet drawn, so that everything it needs is loaded. */
const FAINT = 0.002

type Drawing = { theme: Theme; landmarks: Landmark[]; map: THREE.CanvasTexture }

type PaperMapProps = {
  view: View
  theme: Theme
  /** Whether it is the map that was picked. */
  flat: boolean
  /** Whether the loading screen has lifted. */
  revealed: boolean
}

/**
 * The flat map, laid over the model on the board. No light or shadow falls on it. It is drawn behind the loading screen
 * and kept, since drawing it at the press of the button would hold up the camera.
 */
export function PaperMap({ view, theme, flat, revealed }: PaperMapProps) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const { landmarks } = useCampusData()
  const [drawing, setDrawing] = useState<Drawing | null>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.MeshBasicMaterial>(null)
  const current = drawing?.theme === theme && drawing.landmarks === landmarks

  useEffect(() => {
    if (current) return
    let cancelled = false
    const draw = () => {
      if (cancelled) return
      const map = createPaperMap(theme, landmarks)
      gl.initTexture(map)
      setDrawing({ theme, landmarks, map })
      invalidate()
    }
    // A typeface that fails has a stand-in.
    const timer = window.setTimeout(() => document.fonts.load(FONT).then(draw, draw), revealed && !flat ? LATER : 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [current, flat, gl, invalidate, landmarks, revealed, theme])

  useEffect(() => () => drawing?.map.dispose(), [drawing])

  useFrame(() => {
    if (!mesh.current || !material.current) return
    mesh.current.visible = view.flatness > 0 || !revealed
    material.current.opacity = Math.max(FAINT, view.flatness)
    // Cuts the corners off at the same place, however faint it is.
    material.current.alphaTest = material.current.opacity / 2
  }, -1)

  if (!drawing) return null
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position-y={LIFT} renderOrder={ORDER}>
      <planeGeometry args={[WORLD_W, WORLD_D]} />
      <meshBasicMaterial ref={material} map={drawing.map} transparent opacity={FAINT} alphaTest={FAINT / 2} depthTest={false} depthWrite={false} />
    </mesh>
  )
}
