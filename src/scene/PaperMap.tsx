import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { cornersOnBoard } from '../lib/boardView'
import { useCampusData } from '../lib/campusData'
import { MapSquares, sameMap } from '../lib/mapSquares'
import { createPaperMap, discard, landColor, SHEET_DENSITY, type Drawn, type Patch } from '../lib/paperMap'
import { MAP_H, MAP_W, MAP_X, MAP_Y, SCALE, toMap, WORLD_D, WORLD_W } from '../lib/space'
import type { Theme } from '../lib/theme'
import { isBare, type View } from './view'

/** The sheet lies just clear of the slab under it. */
const LIFT = 0.02
/** Typeface of the names on it. */
const FONT = '600 16px "Anuphan Variable"'
/** How long a drawing that nobody looks at waits before it is made again, in milliseconds. The light changes meanwhile. */
const LATER = 2500
/** Drawn after all that stands on the board, and before the route. The sharper squares lie on the whole. */
const ORDER = 1
const SQUARES_ORDER = 1.5
/** Before everything, for when nothing under it is to be seen. */
const FIRST = -1
/** The plain sheet around it reaches farther than the camera sees. Under the map, and low enough not to come through it. */
const BLANK = { side: 3000, low: -0.3, order: 0.9 }
/** As good as nothing, yet drawn, so that everything it needs is loaded. */
const FAINT = 0.002

/** The sharper squares are drawn once the camera has stood still this long, in milliseconds, and until it moves again. */
const SETTLED = 120
/** Room around the picture that they cover too, as a share of the picture, so that small moves need no new ones. */
const SPARE = 0.08
/** How much sharper than the drawing the screen has to be for them to be worth it. */
const WORTH = 1.15
/** How sharp a picture taken of the map is at least, in pixels per reference pixel. It may be larger than the screen. */
const PHOTO_DENSITY = 4096 / MAP_W

type Drawing = Drawn & { map: THREE.CanvasTexture }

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
 * drawn once more in squares as sharp as the screen is, whenever the camera comes to rest.
 */
export function PaperMap({ view, theme, flat, named, polygons, revealed }: PaperMapProps) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const { landmarks } = useCampusData()
  const [drawing, setDrawing] = useState<Drawing | null>(null)
  const [squares] = useState(() => new MapSquares(SQUARES_ORDER))
  const mesh = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.MeshBasicMaterial>(null)
  const blank = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>(null)
  const rest = useRef({ matrix: new THREE.Matrix4(), since: 0 })
  const current = sameMap(drawing, { theme, landmarks, named, polygons })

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

  // Lets go of a drawing once another one has taken its place.
  const last = useRef(drawing?.map)
  useEffect(() => {
    if (last.current && last.current !== drawing?.map) discard(last.current)
    last.current = drawing?.map
  }, [drawing])
  useEffect(() => () => last.current?.dispose(), [])

  // A graphics card that was taken away forgets the squares, and nothing else has them.
  useEffect(() => {
    const canvas = gl.domElement
    const forget = () => squares.clear()
    canvas.addEventListener('webglcontextrestored', forget)
    return () => {
      canvas.removeEventListener('webglcontextrestored', forget)
      squares.clear()
    }
  }, [gl, squares])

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
    if (!blank.current) return
    blank.current.visible = view.blankness > 0
    blank.current.material.opacity = view.blankness
    // Over the model while that still shows. After that the map is there first, and this only fills what is beside it.
    blank.current.material.depthTest = bare
  }, -1)

  // Once the camera has moved.
  useFrame(({ camera, size, viewport }) => {
    const drawn = { theme, landmarks, named, polygons }
    const shown = view.flatness === 1 && current
    squares.group.visible = shown && squares.shows(drawn)
    if (!shown) {
      // The room they take is needed for the model.
      if (view.flatness === 0) squares.clear()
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
    const onScreen = (size.height * viewport.dpr * SCALE) / span
    const density = view.photo ? Math.max(onScreen, PHOTO_DENSITY) : onScreen
    if (density < SHEET_DENSITY * WORTH) {
      squares.clear()
      return
    }
    const resting = !view.dragging && now - rest.current.since >= SETTLED
    if (!resting || squares.fill(gl, drawn, patch, density)) invalidate()
    squares.group.visible = squares.shows(drawn)
  }, 0.5)

  if (!drawing) return null
  return (
    <>
      <mesh ref={blank} rotation-x={-Math.PI / 2} position-y={BLANK.low} renderOrder={BLANK.order} visible={false}>
        <planeGeometry args={[BLANK.side, BLANK.side]} />
        <meshBasicMaterial color={landColor(theme)} transparent depthTest={false} depthWrite={false} />
      </mesh>
      <mesh ref={mesh} rotation-x={-Math.PI / 2} position-y={LIFT} renderOrder={ORDER}>
        <planeGeometry args={[WORLD_W, WORLD_D]} />
        <meshBasicMaterial ref={material} map={drawing.map} transparent opacity={FAINT} alphaTest={FAINT / 2} depthTest={false} depthWrite={false} />
      </mesh>
      <primitive object={squares.group} position-y={LIFT} />
    </>
  )
}
