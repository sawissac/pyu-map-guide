import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useEffectEvent, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { bridgeHeight } from '../lib/bridges'
import { BODY, character, type Rider } from '../lib/character'
import { useChibiModels, watchChibis } from '../lib/chibiModel'
import { createContactShadow } from '../lib/contactShadow'
import { moveOnFoot } from '../lib/footPhysics'
import { pushOf, watchActionKeys, watchDoingKeys, watchMoveKeys } from '../lib/moveKeys'
import { blocked, freeSpot, startAt } from '../lib/obstacles'
import { bankNear, benchNear, setPerchState, type Doing, type Perch } from '../lib/perch'
import type { View } from './view'
import { Walker } from './Walker'

/**
 * The boy and the girl: how fast they run, how many times faster while boosting, and their speed upward as they jump.
 * How quickly they turn to where they are sent, a second, and the radians in a second that the view swings round after
 * them as they run to a side.
 */
const FOOT = { speed: 3.2, boost: 1.7, jump: 4.3, turn: 11, swing: 0.9 }
/**
 * On the way to a bench or the water's edge, and back off a bench: how fast they walk there, how near is there, and the
 * seconds after which they let it be. How quickly they get up onto a seat, a second.
 */
const SEAT = { pace: 1.5, there: 0.03, patience: 2.5, rise: 9 }
/** Height over the ground that the camera looks at, a little above their head. */
const EYE = 0.9

/** The way from one angle to another, the short way round. */
const between = (from: number, to: number) => THREE.MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI

/** Turned to the viewer, so that whoever is picked is seen from the front first. */
const toViewer = () => character.heading + Math.PI

type CharacterProps = {
  rider: Rider
  /** Whether someone is out exploring. */
  roaming: boolean
  view: View
  /** Called when they could not be loaded, so that there is nobody to explore as. */
  onMissing: () => void
}

/** The boy or the girl people explore as. They are only there while `roaming`. */
export function Character({ rider, roaming, view, onMissing }: CharacterProps) {
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)
  const models = useChibiModels(roaming)
  const shade = useRef<THREE.Mesh>(null)
  const keys = useRef(new Set<string>())
  /** The speed over the ground. Whoever comes next takes over that of the one before. */
  const momentum = useRef({ vx: 0, vz: 0 })
  /** Which way the boy or the girl was sent last, in radians as their heading. */
  const aim = useRef(0)
  /** Where they are walking to sit down, or from a seat, and for how long. There, `doing` starts. */
  const errand = useRef<{ to: [x: number, z: number]; perch: Perch | null; doing: Doing | null; spent: number } | null>(null)
  /** How high they are off the ground, and how fast they rise. */
  const air = useRef({ height: 0, rise: 0 })
  const shadow = useMemo(() => createContactShadow(), [])

  useEffect(
    () => () => {
      shadow.geometry.dispose()
      shadow.material.dispose()
    },
    [shadow],
  )

  const giveUp = useEffectEvent(onMissing)
  useEffect(() => {
    if (roaming) return watchChibis(() => giveUp())
  }, [roaming])

  // Put down on a road near where the camera was looking.
  useEffect(() => {
    if (!roaming) return
    const { x, z } = view.focus
    const start = startAt(x, z, Math.atan2(camera.position.x - x, camera.position.z - z))
    character.x = start.x
    character.z = start.z
    character.heading = start.heading
    character.facing = aim.current = toViewer()
    character.eye = bridgeHeight(start.x, start.z) + EYE
    character.moving = false
    momentum.current = { vx: 0, vz: 0 }
    air.current = { height: 0, rise: 0 }
    character.jump = false
    character.wake = invalidate
    const held = keys.current
    const stop = watchMoveKeys(held, invalidate)
    const stopActions = watchActionKeys(
      (down) => {
        character.boost.key = down
        invalidate()
      },
      () => {
        character.jump = true
        invalidate()
      },
    )
    const stopDoing = watchDoingKeys((doing) => {
      character.ask = doing
      invalidate()
    })
    invalidate()
    return () => {
      stop()
      stopActions()
      stopDoing()
      held.clear()
      character.wake = () => {}
      character.stick.right = 0
      character.stick.ahead = 0
      character.boost.key = character.boost.button = false
      character.resting = false
    }
  }, [camera, invalidate, roaming, view])

  useEffect(() => {
    character.rider = roaming ? rider : null
    return () => {
      character.rider = null
      // Nobody is left sitting on a bench, which the next one could not stand on.
      if (character.perch) [character.x, character.z] = character.perch.exit
      character.ask = character.doing = character.perch = errand.current = null
      character.seat = 0
      setPerchState()
    }
  }, [rider, roaming])

  // Whoever takes over may have to step clear of a bench the other was on the way to.
  useEffect(() => {
    if (blocked(character.x, character.z)) [character.x, character.z] = freeSpot(character.x, character.z)
    air.current.rise = 0
    character.facing = aim.current = toViewer()
    invalidate()
  }, [invalidate, rider])

  /**
   * Sits them down, keeps them there and gets them up, and says what they could do where they are. Returns whether that
   * is what moves them now. `pushed` is whether they are sent somewhere, which ends it, as a jump does.
   */
  const seated = (pushed: boolean, step: number) => {
    const leaves = pushed || character.jump
    const asked = character.paused ? null : character.ask
    character.ask = null
    const free = !character.doing && !errand.current && air.current.height === 0
    const bench = free ? benchNear(character.x, character.z) : null
    const bank = free ? bankNear(character.x, character.z) : null

    if (character.doing) {
      if (leaves || asked === character.doing) {
        const { perch } = character
        // Off a bench they have to step down. From the bank they just get up.
        errand.current = perch && perch.seat > 0 ? { to: perch.exit, perch: null, doing: null, spent: 0 } : null
        character.doing = character.perch = null
      } else if (asked && (asked === 'sit' || character.perch?.cast)) {
        character.doing = asked
      }
    } else if (errand.current) {
      // On the way there they can still think better of it. On the way off a bench they cannot stop on it.
      if (errand.current.perch && leaves) errand.current = null
    } else if (asked && !leaves) {
      const perch = asked === 'fish' ? (bank?.cast ? bank : null) : (bench ?? bank)
      if (perch) errand.current = { to: [perch.x, perch.z], perch, doing: asked, spent: 0 }
    }

    const way = errand.current
    if (way) {
      const [dx, dz] = [way.to[0] - character.x, way.to[1] - character.z]
      const far = Math.hypot(dx, dz)
      const go = Math.min(far, SEAT.pace * step)
      if (far > SEAT.there) {
        character.x += (dx / far) * go
        character.z += (dz / far) * go
        aim.current = Math.atan2(-dx, -dz)
      }
      way.spent += step
      if (far - go <= SEAT.there || way.spent > SEAT.patience) {
        if (way.perch) {
          aim.current = way.perch.facing
          character.perch = way.perch
          character.doing = way.doing
        }
        errand.current = null
      }
    }

    const seat = character.perch?.seat ?? 0
    character.seat = Math.abs(seat - character.seat) < 0.002 ? seat : THREE.MathUtils.damp(character.seat, seat, SEAT.rise, step)
    setPerchState({
      canSit: character.doing !== null || bench !== null || bank !== null,
      canFish: character.doing ? !!character.perch?.cast : !!bank?.cast,
      doing: character.doing,
    })
    if (!character.doing && !errand.current) return false
    const off = between(character.facing, aim.current)
    character.facing += off * (1 - Math.exp(-FOOT.turn * step))
    character.moving = errand.current !== null || Math.abs(off) > 0.01 || character.seat !== seat
    character.resting = !character.moving
    return true
  }

  useFrame((_, delta) => {
    if (!roaming || !shade.current) return
    const step = Math.min(delta, 1 / 24)
    const [keyRight, keyAhead] = character.paused ? [0, 0] : pushOf(keys.current)
    const right = THREE.MathUtils.clamp(keyRight + character.stick.right, -1, 1)
    const ahead = THREE.MathUtils.clamp(keyAhead + character.stick.ahead, -1, 1)
    character.heading -= right * FOOT.swing * step
    const pace = FOOT.speed * (character.boost.key || character.boost.button ? FOOT.boost : 1)
    const up = air.current

    if (seated(right !== 0 || ahead !== 0, step)) {
      momentum.current = { vx: 0, vz: 0 }
      character.jump = false
    } else {
      // Only off the ground. A press in mid air is dropped.
      if (character.jump && up.height === 0 && !character.paused) up.rise = FOOT.jump
      character.jump = false

      // They go to any side of the picture, and towards the viewer.
      const asked = pace / Math.max(1, Math.hypot(right, ahead))
      const [sin, cos] = [Math.sin(character.heading), Math.cos(character.heading)]
      const goal: [number, number] | null = right || ahead ? [(cos * right - sin * ahead) * asked, (-sin * right - cos * ahead) * asked] : null
      if (goal) aim.current = Math.atan2(-goal[0], -goal[1])
      const off = between(character.facing, aim.current)
      character.facing += off * (1 - Math.exp(-FOOT.turn * step))
      const body = { x: character.x, z: character.z, ...momentum.current, height: up.height, rise: up.rise }
      moveOnFoot(body, goal, step)
      character.x = body.x
      character.z = body.z
      momentum.current = { vx: body.vx, vz: body.vz }
      up.height = body.height
      up.rise = body.rise
      character.moving = right !== 0 || body.vx !== 0 || body.vz !== 0 || Math.abs(off) > 0.01
      character.resting = !character.moving && !up.height
    }

    character.pace = errand.current ? SEAT.pace : Math.hypot(momentum.current.vx, momentum.current.vz)
    character.height = up.height

    // Smaller and fainter the higher they are, which also says how high that is.
    const ground = bridgeHeight(character.x, character.z)
    shade.current.position.set(character.x, ground + 0.03, character.z)
    shade.current.scale.setScalar(BODY * 2.4 * Math.max(0.55, 1 - up.height * 0.08))
    shadow.material.uniforms.uStrength.value = 0.6 / (1 + up.height * 1.2)

    // The camera keeps level while they jump.
    const eye = ground + EYE + character.seat
    character.eye = THREE.MathUtils.damp(character.eye, eye, 9, step)
    if (character.moving || up.height || Math.abs(eye - character.eye) > 0.01) invalidate()
  })

  if (!models) return null
  return (
    <>
      {roaming && <Walker who={rider} models={models} />}
      <mesh ref={shade} geometry={shadow.geometry} material={shadow.material} visible={roaming} />
    </>
  )
}
