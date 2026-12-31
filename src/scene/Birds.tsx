import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BIRD_KINDS, STAND, createBirdBody, FLYING_SIZE, createBirdWing, createFlocks, createPerched, createStandingBird } from '../lib/birds'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { sightOf, type Culler } from '../lib/culling'
import { useClose } from './detail'

/** A flying one is about a third as long as a car. */
const STANDING = 0.4
/** Height of the picture, in world units, up to which their shadows are more than a dot. */
const SHADOW_UP_TO = 60

/** Flocks of birds flapping round and round, and others pecking on the lawns. */
export function Birds({ culler }: { culler: Culler }) {
  const casts = useClose(culler, SHADOW_UP_TO)
  const bodies = useRef<(THREE.InstancedMesh | null)[]>([])
  const wings = useRef<(THREE.InstancedMesh | null)[]>([])
  const stands = useRef<(THREE.InstancedMesh | null)[]>([])
  const shapes = useMemo(
    () => BIRD_KINDS.map((kind) => ({ id: kind.id, body: createBirdBody(kind), wing: createBirdWing(kind), stand: createStandingBird(kind) })),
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
      for (const { body, wing, stand } of shapes) {
        body.dispose()
        wing.dispose()
        stand.dispose()
      }
      material.dispose()
    },
    [shapes, material],
  )

  return shapes.map(({ id, body, wing, stand }, kind) => {
    const count = birds.filter((bird) => bird.kind === kind).length
    return (
      <group key={id}>
        <instancedMesh
          ref={(mesh) => {
            bodies.current[kind] = mesh
          }}
          args={[body, material, count]}
          castShadow={casts}
          frustumCulled={false}
        />
        <instancedMesh
          ref={(mesh) => {
            wings.current[kind] = mesh
          }}
          args={[wing, material, count * 2]}
          castShadow={casts}
          frustumCulled={false}
        />
        <instancedMesh
          ref={(mesh) => {
            stands.current[kind] = mesh
          }}
          args={[stand, material, perched.filter((bird) => bird.kind === kind).length]}
          castShadow={casts}
          frustumCulled={false}
        />
      </group>
    )
  })
}
