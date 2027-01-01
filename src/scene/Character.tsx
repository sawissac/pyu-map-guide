import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BALL_FEEL, FOOT_FEEL, moveBall } from '../lib/ballPhysics'
import { moveBird } from '../lib/birdPhysics'
import { BIRD_KINDS, createBirdBody, createBirdWing, FLYING_SIZE } from '../lib/birds'
import { bridgeHeight } from '../lib/bridges'
import { BALL, character, onFoot, type Rider } from '../lib/character'
import { createBall } from '../lib/characterModel'
import { useChibiModels } from '../lib/chibiModel'
import { createClayMaterial } from '../lib/clayMaterial'
import { createContactShadow } from '../lib/contactShadow'
import { pushOf, watchActionKeys, watchDoingKeys, watchMoveKeys } from '../lib/moveKeys'
import { blocked, freeSpot, startAt, wallTop } from '../lib/obstacles'
import { bankNear, benchNear, setPerchState, type Doing, type Perch } from '../lib/perch'
import type { View } from './view'
import { Walker } from './Walker'

/** World units in a second. */
const SPEED = 7
/** Backing up is slower. */
const REVERSE = 0.6
/** Radians in a second. */
const TURN = 1.9
/** How many times faster while boosting. */
const BOOST = 1.9
/** The ball's speed upward as it jumps, in world units a second. */
const JUMP = 5.5
/** The bird: its speed, how low it goes, how far it stays over a roof, and how far ahead it looks for one. */
const FLY = { speed: 9, low: 2.2, over: 1.1, ahead: [0, 1.5, 3, 4.5] }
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
const axle = new THREE.Vector3()
/** Height over the ground that the camera looks at, a little above the ball. */
const EYE = 0.9

/** How high the bird has to be, so that no roof here or just ahead is in its way. */
function leastHeight(x: number, z: number, heading: number) {
  const roofs = FLY.ahead.map((far) => wallTop(x - Math.sin(heading) * far, z - Math.cos(heading) * far) + FLY.over)
  return Math.max(bridgeHeight(x, z) + FLY.low, ...roofs)
}

/** The way from one angle to another, the short way round. */
const between = (from: number, to: number) => THREE.MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI

/** Turned to the viewer, so that whoever is picked is seen from the front first. */
const toViewer = () => character.heading + Math.PI

type CharacterProps = {
  rider: Rider
  /** Whether someone is out exploring. */
  roaming: boolean
  view: View
}

/** The ball people roll around, the bird they fly, or the boy or girl they walk as. It only moves while `roaming`. */
export function Character({ rider, roaming, view }: CharacterProps) {
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)
  const walking = roaming && onFoot(rider)
  // Until they are here, and if they cannot be loaded, the ball takes their place.
  const models = useChibiModels(walking)
  const whole = useRef<THREE.Group>(null)
  const ball = useRef<THREE.Mesh>(null)
  const bird = useRef<THREE.Group>(null)
  const wings = useRef<(THREE.Mesh | null)[]>([])
  const shade = useRef<THREE.Mesh>(null)
  const keys = useRef(new Set<string>())
  /** The speed over the ground. Whoever comes next takes over that of the one before. */
  const momentum = useRef({ vx: 0, vz: 0 })
  /** Which way the boy or the girl was sent last, in radians as their heading. */
  const aim = useRef(0)
  /** Where they are walking to sit down, or from a seat, and for how long. There, `doing` starts. */
  const errand = useRef<{ to: [x: number, z: number]; perch: Perch | null; doing: Doing | null; spent: number } | null>(null)
  /** How high it is, how fast it rises, how far the bird is through a wingbeat and how wide it beats. */
  const air = useRef({ height: 0, rise: 0, beat: 0, spread: 0.7 })
  const shapes = useMemo(() => {
    const macaw = BIRD_KINDS[2]
    return { ball: createBall(), body: createBirdBody(macaw), wing: createBirdWing(macaw) }
  }, [])
  // The ball has a portrait light of its own. Neither gets dents, which would crawl as they move.
  const materials = useMemo(() => {
    const plumage = createClayMaterial({ vertexColors: true, roughness: 0.7, dent: 0 })
    plumage.side = THREE.DoubleSide
    return { ball: createClayMaterial({ vertexColors: true, roughness: 0.5, dent: 0, hero: true }), bird: plumage }
  }, [])

  const shadow = useMemo(() => createContactShadow(), [])

  useEffect(
    () => () => {
      shadow.geometry.dispose()
      shadow.material.dispose()
    },
    [shadow],
  )

  useEffect(
    () => () => {
      for (const part of [...Object.values(shapes), ...Object.values(materials)]) part.dispose()
    },
    [shapes, materials],
  )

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
    air.current = { height: 0, rise: 0, beat: 0, spread: 0.7 }
    character.jump = false
    const held = keys.current
    const stop = watchMoveKeys(held, invalidate)
    const stopActions = watchActionKeys(
      (down) => {
        character.boost.key = down
        invalidate()
      },
      (down) => {
        character.climb.key = down
        if (down) character.jump = true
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
      character.stick.right = 0
      character.stick.ahead = 0
      character.boost.key = character.boost.button = false
      character.climb.key = character.climb.button = false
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

  // Whoever takes over from the bird drops from where it was, and not onto a roof.
  useEffect(() => {
    if (rider !== 'bird' && blocked(character.x, character.z)) [character.x, character.z] = freeSpot(character.x, character.z)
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
    if (!roaming || !whole.current || !ball.current || !bird.current || !shade.current) return
    const step = Math.min(delta, 1 / 24)
    const flying = rider === 'bird'
    const foot = onFoot(rider)
    const [keyRight, keyAhead] = character.paused ? [0, 0] : pushOf(keys.current)
    const right = THREE.MathUtils.clamp(keyRight + character.stick.right, -1, 1)
    // A bird does not fly backwards: pulling back only slows it.
    const ahead = THREE.MathUtils.clamp(keyAhead + character.stick.ahead, flying ? 0 : -1, 1)
    character.heading -= right * (foot ? FOOT.swing : TURN) * step
    const boosted = character.boost.key || character.boost.button
    const pace = foot ? FOOT.speed * (boosted ? FOOT.boost : 1) : (flying ? FLY.speed : SPEED) * (boosted ? BOOST : 1)
    const up = air.current
    const ground = bridgeHeight(character.x, character.z)

    if (flying) {
      const climbing = !character.paused && (character.climb.key || character.climb.button)
      const body = { x: character.x, z: character.z, ...momentum.current, height: up.height, rise: up.rise }
      moveBird(
        body,
        {
          heading: character.heading,
          pace: ahead * pace,
          braking: keyAhead + character.stick.ahead < 0,
          flapping: climbing,
          floor: leastHeight(character.x, character.z, character.heading),
        },
        step,
      )
      const lift = (body.height - up.height) / step
      character.x = body.x
      character.z = body.z
      momentum.current = { vx: body.vx, vz: body.vz }
      up.height = body.height
      up.rise = body.rise
      // Wings out and nearly still on the way down.
      up.spread = THREE.MathUtils.damp(up.spread, climbing ? 0.85 : lift < -0.3 ? 0.15 : 0.7, 6, step)
      up.beat += step * (climbing ? 17 : 11)
      character.jump = false
      character.moving = true
      character.resting = !right && !climbing && !body.vx && !body.vz && Math.abs(lift) < 0.01

      const flap = Math.sin(up.beat) * up.spread
      for (const [i, side] of [1, -1].entries()) wings.current[i]?.rotation.set(-flap * side, 0, 0)
      // It leans into a turn, and noses up as it climbs.
      bird.current.rotation.x = THREE.MathUtils.damp(bird.current.rotation.x, right * 0.45, 5, step)
      bird.current.rotation.z = THREE.MathUtils.damp(bird.current.rotation.z, THREE.MathUtils.clamp(lift * 0.07, -0.25, 0.4), 5, step)
      whole.current.position.set(character.x, up.height, character.z)
    } else if (foot && seated(right !== 0 || ahead !== 0, step)) {
      momentum.current = { vx: 0, vz: 0 }
      character.jump = false
      whole.current.position.set(character.x, ground + BALL, character.z)
    } else {
      // Only off the ground. A press in mid air is dropped.
      if (character.jump && up.height === 0 && !character.paused) up.rise = foot ? FOOT.jump : JUMP
      character.jump = false

      // On foot they go to any side of the picture, and towards the viewer. The ball only rolls ahead and back.
      const aside = foot ? right : 0
      const asked = (pace * (ahead < 0 && !foot ? REVERSE : 1)) / Math.max(1, Math.hypot(aside, ahead))
      const [sin, cos] = [Math.sin(character.heading), Math.cos(character.heading)]
      const goal: [number, number] | null = aside || ahead ? [(cos * aside - sin * ahead) * asked, (-sin * aside - cos * ahead) * asked] : null
      if (goal) aim.current = Math.atan2(-goal[0], -goal[1])
      const off = between(character.facing, aim.current)
      character.facing += off * (1 - Math.exp(-FOOT.turn * step))
      const body = { x: character.x, z: character.z, ...momentum.current, height: up.height, rise: up.rise }
      moveBall(body, goal, step, foot ? FOOT_FEEL : BALL_FEEL)
      // It turns as far as it went, about the axle that lies across the way it went.
      const [dx, dz] = [body.x - character.x, body.z - character.z]
      const gone = Math.hypot(dx, dz)
      if (gone > 1e-5) ball.current.rotateOnWorldAxis(axle.set(dz / gone, 0, -dx / gone), gone / BALL)
      character.x = body.x
      character.z = body.z
      momentum.current = { vx: body.vx, vz: body.vz }
      up.height = body.height
      up.rise = body.rise
      character.moving = right !== 0 || body.vx !== 0 || body.vz !== 0 || (foot && Math.abs(off) > 0.01)
      character.resting = !character.moving && !up.height
      whole.current.position.set(character.x, ground + BALL + up.height, character.z)
    }

    character.pace = errand.current ? SEAT.pace : Math.hypot(momentum.current.vx, momentum.current.vz)
    character.height = up.height

    // Smaller and fainter the higher it is, which also says how high that is.
    const floor = bridgeHeight(character.x, character.z)
    const clear = Math.max(0, up.height - (flying ? floor : 0))
    shade.current.position.set(character.x, floor + 0.03, character.z)
    shade.current.scale.setScalar(BALL * (flying ? 2 : foot ? 2.4 : 3.4) * Math.max(0.55, 1 - clear * 0.08))
    shadow.material.uniforms.uStrength.value = 0.6 / (1 + clear * (flying ? 0.25 : 1.2))

    // The camera keeps level while the ball jumps, and climbs with the bird.
    const eye = flying ? up.height + 0.25 : ground + EYE + character.seat
    character.eye = THREE.MathUtils.damp(character.eye, eye, 9, step)
    // The ball has no front. Left unturned, it rolls true whichever way it goes.
    whole.current.rotation.y = flying ? character.heading : 0
    if (character.moving || up.height || Math.abs(eye - character.eye) > 0.01) invalidate()
  })

  return (
    <>
      {walking && models && <Walker who={rider} models={models} />}
      <mesh ref={shade} geometry={shadow.geometry} material={shadow.material} visible={roaming} />
      <group ref={whole} visible={roaming}>
        <mesh ref={ball} geometry={shapes.ball} material={materials.ball} visible={rider === 'ball' || (onFoot(rider) && !models)} castShadow />
        {/* The bird is modelled facing +x. */}
        <group ref={bird} rotation={[0, Math.PI / 2, 0, 'YXZ']} scale={FLYING_SIZE} visible={rider === 'bird'}>
          <mesh geometry={shapes.body} material={materials.bird} castShadow />
          {[1, -1].map((side, i) => (
            <mesh
              key={side}
              ref={(mesh) => {
                wings.current[i] = mesh
              }}
              geometry={shapes.wing}
              material={materials.bird}
              // The other wing is the same one, mirrored.
              scale={[1, 1, side]}
              castShadow
            />
          ))}
        </group>
      </group>
    </>
  )
}
