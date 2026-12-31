import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAddedPlots } from '../lib/campusData'
import { clayUniforms } from '../lib/clayMaterial'
import { POOL, POOL_LEVEL, POOL_LIGHT, POOL_SHARP } from '../lib/lampPool'
import { campusPlanting } from '../lib/planting'
import { clearOf } from './planted'

/** Height of the glass above the foot of a lamp at size 1, in world units. */
const GLASS_AT = 1.73
/** Size of the light around the glass, in world units. */
const HALO = 1.5

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
uniform float uNight;
uniform vec3 uLight;
uniform float uSharp;
void main() {
  float r = length(vAt) * 2.0;
  gl_FragColor = vec4(uLight * uNight * pow(max(1.0 - r, 0.0), uSharp), 1.0);
}
`

/** Lies on the ground, or on top of the grass while that is out, or the leaves would stay dark. */
const POOL_VERTEX = /* glsl */ `
varying vec2 vAt;
uniform float uGrass;
void main() {
  vAt = position.xy;
  vec4 centre = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(centre.xyz + vec3(position.x, 0.0, -position.y) * ${POOL.toFixed(1)} + vec3(0.0, ${POOL_LEVEL}, 0.0), 1.0);
}
`

/** Always faces the camera, and stands a little before the lamp, so the lamp does not cut through it. */
const HALO_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  float size = length(instanceMatrix[0].xyz);
  vec4 centre = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, ${GLASS_AT.toFixed(2)}, 0.0, 1.0);
  centre.xy += position.xy * ${HALO.toFixed(1)} * size;
  centre.z += 0.4;
  gl_Position = projectionMatrix * centre;
}
`

function lightMaterial(vertexShader: string, light: [number, number, number], sharp: number, onSurface: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: FRAGMENT,
    uniforms: { uNight: clayUniforms.uNight, uGrass: clayUniforms.uGrass, uLight: { value: new THREE.Vector3(...light) }, uSharp: { value: sharp } },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    // Light on a surface brings out the surface's own colour. Light in the air is added to what is behind it.
    blendSrc: onSurface ? THREE.DstColorFactor : THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  })
}

/**
 * The light of the street lamps at night: a glow around the glass, and a pool on the ground below. Real lights, one for
 * each lamp, would be far too slow. `room` is what a lamp needs beside a building that was added.
 */
export function LampLight({ room }: { room: number }) {
  const plots = useAddedPlots()
  const lamps = useMemo(() => campusPlanting().props.filter(({ kind }) => kind === 'lamp').filter(clearOf(plots, room)), [plots, room])
  const group = useRef<THREE.Group>(null)
  const { square, pools, halos } = useMemo(() => {
    const square = new THREE.PlaneGeometry(1, 1)
    const make = (material: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(square, material, lamps.length)
      const dummy = new THREE.Object3D()
      lamps.forEach(({ x, z, scale }, i) => {
        dummy.position.set(x, 0, z)
        dummy.scale.setScalar(scale)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      mesh.frustumCulled = false
      return mesh
    }
    return {
      square,
      pools: make(lightMaterial(POOL_VERTEX, POOL_LIGHT, POOL_SHARP, true)),
      halos: make(lightMaterial(HALO_VERTEX, [1.1, 0.62, 0.24], 2.6, false)),
    }
  }, [lamps])

  useFrame(() => {
    if (group.current) group.current.visible = clayUniforms.uNight.value > 0
  })

  useEffect(
    () => () => {
      square.dispose()
      for (const mesh of [pools, halos]) {
        ;(mesh.material as THREE.Material).dispose()
        mesh.dispose()
      }
    },
    [square, pools, halos],
  )

  return (
    <group ref={group}>
      <primitive object={pools} />
      <primitive object={halos} />
    </group>
  )
}
