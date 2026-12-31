import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { cornersOnBoard } from '../lib/boardView'
import { useCampusData } from '../lib/campusData'
import { PORTABLE } from '../lib/frameRate'
import { createPaperMap, createPatch, SHEET_DENSITY, type Drawn, type Patch } from '../lib/paperMap'
import { MAP_H, MAP_W, MAP_X, MAP_Y, SCALE, toMap, toWorld, WORLD_D, WORLD_W } from '../lib/space'
import type { Theme } from '../lib/theme'
import { isBare, type View } from './view'

/** The sheet lies just clear of the slab under it. */
const LIFT = 0.02
/** Typeface of the names on it. */
const FONT = '600 16px "Anuphan Variable"'
/** How long a drawing that nobody looks at waits before it is made again, in milliseconds. The light changes meanwhile. */
const LATER = 2500
/** Drawn after all that stands on the board, and before the route. The sharper part lies on the whole. */
const ORDER = 1
const PATCH_ORDER = 1.5
/** Before everything, for when nothing under it is to be seen. */
const FIRST = -1
/** As good as nothing, yet drawn, so that everything it needs is loaded. */
const FAINT = 0.002

/**
 * The sharper part is made once the camera has stood still this long, in milliseconds. It holds a tablet or phone up for
 * a moment, so there it waits until the next swipe would have come.
 */
const SETTLED = PORTABLE ? 350 : 160
/** Room around the picture that it covers too, as a share of the picture, so that small moves need no new one. */
const SPARE = 0.12
/** How much sharper than the drawing the screen has to be for it to be worth it, and how much it may lack before it is made again. */
const WORTH = 1.15
const LACK = 0.8

type Drawing = Drawn & { map: THREE.CanvasTexture }
type Detail = Drawing & { patch: Patch; density: number }

const same = (a: Drawn | null, b: Drawn) => a !== null && a.theme === b.theme && a.landmarks === b.landmarks && a.named === b.named && a.polygons === b.polygons

/** The part of the map in the picture, with some room around it. Null while none of it is. */
function patchInView(camera: THREE.Camera): Patch | null {
  const corners = cornersOnBoard(camera)?.map(([x, z]) => toMap(x, z))
  if (!corners) return null
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const spareX = (east - west) * SPARE
  const spareY = (south - north) * SPARE
  const left = Math.max(MAP_X, west - spareX)
  const top = Math.max(MAP_Y, north - spareY)
  const width = Math.min(MAP_X + MAP_W, east + spareX) - left
  const height = Math.min(MAP_Y + MAP_H, south + spareY) - top
  return width > 1 && height > 1 ? { x: left, y: top, width, height } : null
}

/** Whether a part covers what another one needs, but for the room around it. */
function covers(a: Patch, b: Patch) {
  const spareX = (b.width * SPARE) / (1 + 2 * SPARE)
  const spareY = (b.height * SPARE) / (1 + 2 * SPARE)
  // Where the map ends, there is no more to cover.
  const west = Math.max(MAP_X, a.x) <= Math.max(MAP_X, b.x + (b.x > MAP_X ? spareX : 0)) + 0.5
  const north = Math.max(MAP_Y, a.y) <= Math.max(MAP_Y, b.y + (b.y > MAP_Y ? spareY : 0)) + 0.5
  const east = a.x + a.width >= b.x + b.width - (b.x + b.width < MAP_X + MAP_W ? spareX : 0) - 0.5
  const south = a.y + a.height >= b.y + b.height - (b.y + b.height < MAP_Y + MAP_H ? spareY : 0) - 0.5
  return west && north && east && south
}

type PaperMapProps = {
  view: View
  theme: Theme
  /** Whether it is the map that was picked. */
  flat: boolean
  /** Whether the names are drawn on it. The page writes them over the map otherwise, but a photo does not show those. */
  named: boolean
  /** Whether the shapes it is made of show over it. */
  polygons: boolean
  /** Whether the loading screen has lifted. */
  revealed: boolean
}

/**
 * The flat map, laid over the model on the board. No light or shadow falls on it. It is drawn behind the loading screen
 * and kept, since drawing it at the press of the button would hold up the camera. Up close, the part in the picture is
 * drawn once more as sharp as the screen is, whenever the camera comes to rest.
 */
export function PaperMap({ view, theme, flat, named, polygons, revealed }: PaperMapProps) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const { landmarks } = useCampusData()
  const [drawing, setDrawing] = useState<Drawing | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.MeshBasicMaterial>(null)
  const close = useRef<THREE.Mesh>(null)
  const rest = useRef({ matrix: new THREE.Matrix4(), since: 0 })
  const current = same(drawing, { theme, landmarks, named, polygons })

  useEffect(() => {
    if (current) return
    let cancelled = false
    const draw = () => {
      if (cancelled) return
      const map = createPaperMap({ theme, landmarks, named, polygons })
      gl.initTexture(map)
      setDrawing({ theme, landmarks, named, polygons, map })
      invalidate()
    }
    // A typeface that fails has a stand-in.
    const timer = window.setTimeout(() => document.fonts.load(FONT).then(draw, draw), revealed && !flat ? LATER : 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [current, flat, gl, invalidate, landmarks, named, polygons, revealed, theme])

  useEffect(() => () => drawing?.map.dispose(), [drawing])
  useEffect(() => () => detail?.map.dispose(), [detail])

  useFrame(() => {
    if (!mesh.current || !material.current) return
    mesh.current.visible = view.flatness > 0 || !revealed
    material.current.opacity = Math.max(FAINT, view.flatness)
    // Cuts the corners off at the same place, however faint it is.
    material.current.alphaTest = material.current.opacity / 2
    // Once it hides all that it lies on, it is drawn first and keeps the rest from being worked out: the ground with its
    // water and shadows, and the desk below. That is most of the work of a frame, and what a handheld cannot spare.
    const bare = isBare(view)
    material.current.transparent = !bare
    material.current.depthTest = material.current.depthWrite = bare
    mesh.current.renderOrder = bare ? FIRST : ORDER
    mesh.current.position.y = bare ? 0 : LIFT
  }, -1)

  // Once the camera has moved.
  useFrame(({ camera, size, viewport }) => {
    const laid = view.flatness === 1 && current
    if (close.current) close.current.visible = laid && same(detail, { theme, landmarks, named, polygons })
    if (!laid) {
      // The room it takes is needed for the model.
      if (detail && view.flatness === 0) setDetail(null)
      return
    }
    const now = performance.now()
    camera.updateMatrixWorld()
    if (!rest.current.matrix.equals(camera.matrixWorld)) {
      rest.current.matrix.copy(camera.matrixWorld)
      rest.current.since = now
    }
    const patch = patchInView(camera)
    if (!patch) return
    const span = 2 * camera.position.y * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov) / 2)
    const density = (size.height * viewport.dpr * SCALE) / span
    if (density < SHEET_DENSITY * WORTH) return
    if (detail && same(detail, { theme, landmarks, named, polygons }) && detail.density >= density * LACK && covers(detail.patch, patch)) return
    if (view.dragging || now - rest.current.since < SETTLED) {
      invalidate()
      return
    }
    const map = createPatch({ theme, landmarks, named, polygons }, patch, density)
    gl.initTexture(map)
    setDetail({ theme, landmarks, named, polygons, map, patch, density })
    invalidate()
  }, 0.5)

  if (!drawing) return null
  const [x, z] = detail ? toWorld([detail.patch.x + detail.patch.width / 2, detail.patch.y + detail.patch.height / 2]) : [0, 0]
  return (
    <>
      <mesh ref={mesh} rotation-x={-Math.PI / 2} position-y={LIFT} renderOrder={ORDER}>
        <planeGeometry args={[WORLD_W, WORLD_D]} />
        <meshBasicMaterial ref={material} map={drawing.map} transparent opacity={FAINT} alphaTest={FAINT / 2} depthTest={false} depthWrite={false} />
      </mesh>
      {detail && (
        <mesh
          ref={close}
          rotation-x={-Math.PI / 2}
          position={[x, LIFT, z]}
          scale={[detail.patch.width * SCALE, detail.patch.height * SCALE, 1]}
          renderOrder={PATCH_ORDER}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={detail.map} transparent depthTest={false} depthWrite={false} />
        </mesh>
      )}
    </>
  )
}
