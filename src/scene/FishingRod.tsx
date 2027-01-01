import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { character } from '../lib/character'
import { CHIBI_TALL } from '../lib/chibiLooks'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { join, limb, painted, solid, V } from '../lib/clayShapes'
import { groundFieldTexture } from '../lib/groundField'
import { castAside } from '../lib/perch'
import { WORLD_D, WORLD_W } from '../lib/space'
import { WALKER_TALL } from '../lib/walker'
import { WATER_DROP } from '../lib/waterGlsl'

/* The rod that the boy or the girl holds while fishing, with its line and the float on the water. In world units, facing south. */

const UNIT = WALKER_TALL / CHIBI_TALL
/** Where the middle of both hands is. The same as GRIP in blender/chibi_rig.py, with its axes turned. */
const GRIP = V(0, 2.5, 1.55).multiplyScalar(UNIT)
/** How long the rod is ahead of the hands and behind them, and how steeply it points up, in radians. */
const AHEAD = 0.78
const BEHIND = 0.1
const SLOPE = 0.62
const TIP = V(0, GRIP.y + Math.sin(SLOPE) * AHEAD, GRIP.z + Math.cos(SLOPE) * AHEAD)
/** Pieces of the line, and how far it hangs through. */
const LINKS = 24
const SAG = 0.07
/** How far the float goes up and down on the waves. Now and then a fish pulls it under: every so many seconds, for so long. */
const WAVE = 0.008
const BITE = { every: 9, lasts: 0.9, deep: 0.035 }
/** Seconds until the rod is out, and the float on the water. */
const CAST = 0.6

function createRod() {
  const along = (far: number) => V(0, GRIP.y + Math.sin(SLOPE) * far, GRIP.z + Math.cos(SLOPE) * far)
  return join([
    limb([along(0.08), along(AHEAD * 0.5), along(AHEAD)], [0.0085, 0.006, 0.0035], 6, solid('#b07b46', 0.9)),
    limb([along(-BEHIND), along(0.08)], [0.013, 0.013], 8, solid('#5b4031', 0.9)),
  ])
}

function createFloat() {
  return join([
    // Without the part that is under water.
    painted(new THREE.SphereGeometry(0.032, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.64), (p) => new THREE.Color(p.y > 0 ? '#d8452f' : '#f6f1e6')),
    painted(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 6).translate(0, 0.05, 0), solid('#f6f1e6', 1)),
  ])
}

/**
 * The line goes down to the water, which is painted on the flat ground. So below the lawn it is drawn as if it lay on
 * that ground, and not where the bank on this side is before it.
 */
function createLineMaterial() {
  const material = new THREE.LineBasicMaterial({ color: '#f4f1ea', transparent: true, opacity: 0.75 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uField = { value: groundFieldTexture }
    shader.uniforms.uWorldSize = { value: new THREE.Vector2(WORLD_W, WORLD_D) }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
      if (vAt.y < 0.01) {
        vec4 there = projectionMatrix * viewMatrix * vec4(mix(cameraPosition, vAt, (cameraPosition.y - 0.01) / (cameraPosition.y - vAt.y)), 1.0);
        gl_Position.z = there.z / there.w * gl_Position.w;
      }`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nuniform sampler2D uField;\nuniform vec2 uWorldSize;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vAt.y < 0.0 && texture(uField, mix(cameraPosition, vAt, cameraPosition.y / (cameraPosition.y - vAt.y)).xz / uWorldSize + 0.5).z > 0.0) discard;`,
      )
  }
  return material
}

export function FishingRod() {
  const whole = useRef<THREE.Group>(null)
  const float = useRef<THREE.Mesh>(null)
  const out = useRef(0)
  const shapes = useMemo(() => ({ rod: createRod(), float: createFloat() }), [])
  const clay = useMemo(() => createClayMaterial({ vertexColors: true, roughness: 0.55, dent: 0 }), [])
  const wetClay = useMemo(() => createClayMaterial({ variant: 'sunk', vertexColors: true, roughness: 0.55, dent: 0 }), [])
  const line = useMemo(() => {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINKS + 1) * 3), 3))
    const made = new THREE.Line(geometry, createLineMaterial())
    // It moves with the float, and is never out of sight while its rod is not.
    made.frustumCulled = false
    return made
  }, [])

  useEffect(
    () => () => {
      for (const part of [shapes.rod, shapes.float, clay, wetClay, line.geometry, line.material]) part.dispose()
    },
    [shapes, clay, wetClay, line],
  )

  // After the walker, which sits down first.
  useFrame((_, delta) => {
    if (!whole.current || !float.current) return
    const { doing, perch } = character
    const fishing = doing === 'fish' && perch !== null
    whole.current.visible = fishing
    if (!fishing) {
      out.current = 0
      return
    }
    out.current = Math.min(1, out.current + delta / CAST)
    const t = THREE.MathUtils.smoothstep(out.current, 0, 1)
    whole.current.position.set(character.x, 0, character.z)
    whole.current.rotation.y = character.facing + Math.PI

    const now = clayUniforms.uStepTime.value
    const bite = (now % BITE.every) / BITE.lasts
    const pull = bite < 1 ? Math.sin(bite * Math.PI) * Math.abs(Math.sin(bite * Math.PI * 3)) : 0
    const at = float.current.position
    // Facing south, their right is to the west.
    at.set(-castAside(perch.cast) * t, THREE.MathUtils.lerp(TIP.y, 0.01 - WATER_DROP + Math.sin(now * 2.1) * WAVE - pull * BITE.deep, t), THREE.MathUtils.lerp(TIP.z, perch.cast, t))
    float.current.rotation.set(Math.sin(now * 1.7) * 0.12, 0, Math.sin(now * 1.3) * 0.12)

    const points = line.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i <= LINKS; i++) {
      const s = i / LINKS
      const sag = SAG * (1 - pull) * 4 * s * (1 - s)
      points.setXYZ(i, at.x * s, Math.max(0.01 - WATER_DROP, THREE.MathUtils.lerp(TIP.y, at.y + 0.07, s) - sag), THREE.MathUtils.lerp(TIP.z, at.z, s))
    }
    points.needsUpdate = true
  }, 0.6)

  return (
    <group ref={whole} visible={false}>
      <mesh geometry={shapes.rod} material={clay} castShadow />
      <mesh ref={float} geometry={shapes.float} material={wetClay} />
      <primitive object={line} />
    </group>
  )
}
