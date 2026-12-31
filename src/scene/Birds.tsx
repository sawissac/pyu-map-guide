import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BIRD_KINDS, STAND, createBirdBody, createBirdSpeck, FLYING_SIZE, createBirdWing, createFlocks, createPerched, createStandingBird, createWingSpeck } from '../lib/birds'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { sightOf, type Culler } from '../lib/culling'
import { useClose } from './detail'

/** A flying one is about a third as long as a car. */
const STANDING = 0.4
/** Height of the picture, in world units, up to which they are more than a few pixels long. From there on they are much simpler and cast no shadow. */
const CLOSE_UP_TO = 60
/** And up to which they are drawn at all. */
const SEEN_UP_TO = 230

/** Flocks of birds flapping round and round, and others pecking on the lawns. */
export function Birds({ culler }: { culler: Culler }) {
  const close = useClose(culler, CLOSE_UP_TO)
  const there = useClose(culler, SEEN_UP_TO)
  const bodies = useRef<(THREE.InstancedMesh | null)[]>([])
  const wings = useRef<(THREE.InstancedMesh | null)[]>([])
  const stands = useRef<(THREE.InstancedMesh | null)[]>([])
  const shapes = useMemo(
    () =>
      BIRD_KINDS.map((kind) => {
        const speck = createBirdSpeck(kind)
        return {
          id: kind.id,
          near: { body: createBirdBody(kind), wing: createBirdWing(kind), stand: createStandingBird(kind) },
          far: { body: speck, wing: createWingSpeck(kind), stand: speck },
        }
      }),
    [],
  )
  const birds = useMemo(() => createFlocks(), [])
  const perched = useMemo(() => createPerched(), [])
  const material = useMemo(() => {
    const clay = createClayMaterial({ vertexColors: true, roughness: 0.7, dent: 0.45 })
    clay.side = THREE.DoubleSide
    return clay
  }, [])
  const scratch = useMemo(() => ({ dummy: new THREE.Object3D(), flap: new THREE.Matrix4(), mirror: new THREE.Matrix4(), wing: new THREE.Matrix4() }), [])

  useFrame(({ camera }) => {
    if (!there) return
    const time = clayUniforms.uStepTime.value
    const { dummy, flap, mirror, wing } = scratch
    const seen = sightOf(camera)
    // Those in view fill the first places, and no others are drawn.
    const flying = BIRD_KINDS.map(() => 0)
    const standing = BIRD_KINDS.map(() => 0)
    dummy.scale.setScalar(FLYING_SIZE)
    for (const bird of birds) {
      const angle = bird.start + time * bird.turn
      const bob = Math.sin(time * 1.3 + bird.beat)
      dummy.position.set(bird.x + Math.cos(angle) * bird.radius, bird.y + bob * 0.35, bird.z + Math.sin(angle) * bird.radius)
      // With room to spare for its shadow, which falls some way off.
      if (!seen(dummy.position, 5)) continue
      const place = flying[bird.kind]++
      // Along the circle, whichever way round it goes.
      const way = Math.sign(bird.turn)
      dummy.rotation.set(0, Math.atan2(-Math.cos(angle) * way, -Math.sin(angle) * way), 0)
      dummy.updateMatrix()
      bodies.current[bird.kind]?.setMatrixAt(place, dummy.matrix)

      const lift = Math.sin(time * 11 + bird.beat) * 0.75
      for (const [i, side] of [1, -1].entries()) {
        wing
          .copy(dummy.matrix)
          .multiply(flap.makeRotationX(-lift * side))
          .multiply(mirror.makeScale(1, 1, side))
        wings.current[bird.kind]?.setMatrixAt(place * 2 + i, wing)
      }
    }

    dummy.scale.setScalar(STANDING)
    for (const bird of perched) {
      // Now and then it dips to peck.
      const peck = Math.max(0, Math.sin(time * 1.7 + bird.beat)) ** 6
      dummy.position.set(bird.x, STAND * STANDING, bird.z)
      if (!seen(dummy.position, 1.5)) continue
      dummy.rotation.set(0, bird.turn, -peck * 0.55, 'YXZ')
      dummy.updateMatrix()
      stands.current[bird.kind]?.setMatrixAt(standing[bird.kind]++, dummy.matrix)
    }
    BIRD_KINDS.forEach((_, kind) => {
      for (const [mesh, count] of [
        [bodies.current[kind], flying[kind]],
        [wings.current[kind], flying[kind] * 2],
        [stands.current[kind], standing[kind]],
      ] as const) {
        if (!mesh) continue
        mesh.count = count
        mesh.instanceMatrix.needsUpdate = true
      }
    })
  }, 0.5)

  useEffect(
    () => () => {
      for (const { near, far } of shapes) for (const shape of [...Object.values(near), ...Object.values(far)]) shape.dispose()
      material.dispose()
    },
    [shapes, material],
  )

  return shapes.map(({ id, near, far }, kind) => {
    const count = birds.filter((bird) => bird.kind === kind).length
    const { body, wing, stand } = close ? near : far
    return (
      <group key={id} visible={there}>
        <instancedMesh
          ref={(mesh) => {
            bodies.current[kind] = mesh
          }}
          args={[undefined, undefined, count]}
          geometry={body}
          material={material}
          castShadow={close}
          frustumCulled={false}
        />
        <instancedMesh
          ref={(mesh) => {
            wings.current[kind] = mesh
          }}
          args={[undefined, undefined, count * 2]}
          geometry={wing}
          material={material}
          castShadow={close}
          frustumCulled={false}
        />
        <instancedMesh
          ref={(mesh) => {
            stands.current[kind] = mesh
          }}
          args={[undefined, undefined, perched.filter((bird) => bird.kind === kind).length]}
          geometry={stand}
          material={material}
          castShadow={close}
          frustumCulled={false}
        />
      </group>
    )
  })
}
