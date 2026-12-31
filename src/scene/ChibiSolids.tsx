import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, type RefObject } from 'react'
import * as THREE from 'three'
import { extentOf } from '../lib/chibiExtent'
import { CHIBI_HAIR, CHIBI_TALL, momentOf } from '../lib/chibiLooks'
import { useChibiModels, type ChibiModels } from '../lib/chibiModel'
import { drawPortraits, onPortraitWanted, usePortraitsWanted } from '../lib/chibiPortraits'
import { CHIBI_HEIGHT, chibiStage, MOST_CHIBIS, type SolidChibi } from '../lib/chibis'
import { chibiPlain } from '../lib/chibiMaterial'
import { ChibiTroupe, type ChibiFigure } from '../lib/chibiTroupe'
import { clayUniforms } from '../lib/clayMaterial'
import { sightOf } from '../lib/culling'
import { HANDHELD } from '../lib/frameRate'
import { PortraitPainter } from '../lib/portraitPainter'
import type { View } from './view'

/** How the camera sees those who stand about: from which side, and how far they lean back on the flat map. In radians. */
export type Stance = { turn: number; lean: number; stretch: number }
/** The room that a 3D one takes: a box, and how that lies in the world. */
export type Room = { box: THREE.Box3; matrix: THREE.Matrix4 }

/** Room is made for so many at once, so that not every new one has all of them set up again. */
const BY = 25
/** The most that are drawn in full, and with half of the detail. A picture is looked at closely. */
const MOST = HANDHELD ? { near: 4, middle: 20 } : { near: 14, middle: 60 }
/** They are drawn as if this many times as large, as the picture is larger than the page. */
const KEEN = 2
/** Seconds between one and the next, so that they do not all move alike. */
const APART = 0.77
/** Small pictures that are drawn in one frame. */
const PORTRAITS = 6

const right = new THREE.Vector3()

const figureOf = ({ who, solid, at, size }: SolidChibi): ChibiFigure => ({
  look: { who, hair: solid.hair, face: solid.face, colors: solid.colors, extra: solid.extra },
  at: new THREE.Vector3(...at),
  turn: solid.front + THREE.MathUtils.degToRad(solid.turn),
  tilt: new THREE.Quaternion(),
  tall: CHIBI_HEIGHT * size,
  move: solid.move,
  time: 0,
})

/** Draws the small pictures that the page asks for. */
function Portraits({ models }: { models: ChibiModels }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const painter = useMemo(() => new PortraitPainter(gl, models), [gl, models])

  useEffect(() => {
    const stop = onPortraitWanted(invalidate)
    invalidate()
    return () => {
      stop()
      painter.dispose()
    }
  }, [invalidate, painter])

  useFrame(() => {
    if (drawPortraits(PORTRAITS, (portrait) => painter.draw(portrait))) invalidate()
  }, 0.2)

  return null
}

type ChibiSolidsProps = {
  chibis: readonly SolidChibi[]
  view: View
  stance: RefObject<Stance>
  /** Where to say what room each takes. */
  rooms: Map<number, Room>
  /** Nothing moves by itself. */
  still: boolean
  renderOrder: number
}

/** The boys and girls in 3D that photo mode puts on the map. They face where they are turned, and can be walked around. */
export function ChibiSolids({ chibis, view, stance, rooms, still, renderOrder }: ChibiSolidsProps) {
  const wanted = usePortraitsWanted()
  const models = useChibiModels(wanted || chibis.length > 0)
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const seats = Math.min(MOST_CHIBIS, Math.ceil(chibis.length / BY) * BY)

  const troupe = useMemo(() => {
    if (!models || !seats) return null
    const anybody = (['boy', 'girl'] as const).flatMap((who) => Array.from({ length: CHIBI_HAIR * seats }, (_, i) => ({ who, hair: i % CHIBI_HAIR })))
    const made = new ChibiTroupe(models, anybody, MOST)
    made.group.traverse((part) => {
      part.renderOrder = renderOrder + 1
    })
    made.shade.renderOrder = renderOrder
    return made
  }, [models, renderOrder, seats])
  const figures = useMemo(() => chibis.map(figureOf), [chibis])

  useEffect(() => () => troupe?.dispose(), [troupe])

  // Their shadows go along with them at once.
  useEffect(() => {
    gl.shadowMap.needsUpdate = true
    invalidate()
    return () => {
      gl.shadowMap.needsUpdate = true
    }
  }, [figures, gl, invalidate, troupe])

  useEffect(() => {
    chibiStage.momentOf = (id) => {
      const i = chibis.findIndex((chibi) => chibi.id === id)
      if (!models || i < 0) return null
      const { look, move, time } = figures[i]
      return (time / models[look.who].moves[move].seconds) % 1
    }
    return () => {
      chibiStage.momentOf = null
    }
  }, [chibis, figures, models])

  // Once the camera is where it will be, and tipped.
  useFrame(({ camera, size }) => {
    rooms.clear()
    chibiPlain.value = view.flatness
    if (!troupe || !models) return
    const { turn, lean } = stance.current
    right.set(Math.cos(turn), 0, -Math.sin(turn))
    for (const [i, { id, solid }] of chibis.entries()) {
      const figure = figures[i]
      const { seconds } = models[figure.look.who].moves[figure.move]
      const moment = solid.moment ?? (still ? momentOf(figure.move) : null)
      figure.time = moment === null ? clayUniforms.uStepTime.value + id * APART : moment * seconds
      // On the flat map, seen from straight above, they lie down on it to be seen from the front.
      figure.tilt?.setFromAxisAngle(right, -lean * view.flatness)

      const { box } = extentOf(models[figure.look.who], figure.look.hair, figure.move)
      const scale = figure.tall / CHIBI_TALL
      const way = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), figure.turn)
      if (figure.tilt) way.premultiply(figure.tilt)
      rooms.set(id, { box, matrix: new THREE.Matrix4().compose(figure.at, way, new THREE.Vector3().setScalar(scale)) })
    }
    // On white paper the shade under them would look black.
    troupe.shade.material.opacity = 1 - 0.55 * view.flatness
    // What is see-through is drawn last, which here puts it over the flat map. See Chibis.
    troupe.group.traverse((part) => {
      if (part instanceof THREE.Mesh && part !== troupe.shade) part.material.transparent = view.flatness > 0
    })
    troupe.show(figures, camera as THREE.PerspectiveCamera, size.height * KEEN, sightOf(camera))
  }, 0.6)

  return (
    <>
      {models && <Portraits models={models} />}
      {troupe && <primitive object={troupe.group} />}
    </>
  )
}
