import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import type * as THREE from 'three'
import { character } from '../lib/character'
import { useChibiModels } from '../lib/chibiModel'
import { ChibiTroupe } from '../lib/chibiTroupe'
import { clayUniforms } from '../lib/clayMaterial'
import { sightOf, type Culler } from '../lib/culling'
import { HANDHELD } from '../lib/frameRate'
import { WayMaker } from '../lib/makeWay'
import { figureOf, moveGuest, type Guest } from '../lib/partyPeople'
import { useClose } from './detail'
import { FINE_UP_TO } from './PartyPieces'

/** The most that are drawn in full, and with half of the detail. That is nearly a whole party, but fewer in full on a phone. */
const MOST = HANDHELD ? { near: 4, middle: 16 } : { near: 80, middle: 160 }
/** They are drawn with the detail of someone this many times as large, so that they look the same as whoever is out exploring among them. */
const KEEN = HANDHELD ? 2.5 : 4
/** Height of the picture, in world units, up to which their shadows are more than a dot. */
const SHADOW_UP_TO = 60

type PartyPeopleProps = {
  guests: Guest[]
  culler: Culler
  /** Nothing moves by itself. */
  still: boolean
}

/** The boys and girls at some parties, who dance, cheer, walk about and sit in the grass. */
export function PartyPeople({ guests, culler, still }: PartyPeopleProps) {
  const models = useChibiModels(guests.length > 0)
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)
  const troupe = useMemo(() => models && new ChibiTroupe(models, guests.map(({ look }) => look), MOST), [guests, models])
  const figures = useMemo(() => guests.map((guest) => figureOf(guest, still)), [guests, still])
  const wayMaker = useMemo(() => new WayMaker(guests, figures), [guests, figures])

  useEffect(() => {
    if (!troupe) return
    // Shadows are not drawn again by themselves while the map stands still.
    const redraw = () => {
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    redraw()
    return () => {
      troupe.dispose()
      redraw()
    }
  }, [gl, invalidate, troupe])

  const casts = useClose(culler, SHADOW_UP_TO)
  useEffect(() => {
    troupe?.cast(casts)
    gl.shadowMap.needsUpdate = true
  }, [casts, gl, troupe])

  // After the camera has moved.
  useFrame(({ camera, size }, delta) => {
    if (!troupe || !models) return
    const visible = culler.span < FINE_UP_TO
    if (troupe.group.visible !== visible) {
      troupe.group.visible = visible
      gl.shadowMap.needsUpdate = true
    }
    if (!visible) return
    if (!still) for (const [i, guest] of guests.entries()) moveGuest(guest, figures[i], clayUniforms.uStepTime.value, models)
    if (wayMaker.update(figures, character.rider, Math.min(delta, 1 / 24), !still)) invalidate()
    troupe.show(figures, camera as THREE.PerspectiveCamera, size.height * culler.finer, sightOf(camera), KEEN / culler.finer)
  }, 0.6)

  return troupe && <primitive object={troupe.group} />
}
