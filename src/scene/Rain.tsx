import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clayUniforms } from '../lib/clayMaterial'
import { frameCount } from '../lib/frameCount'
import { HANDHELD } from '../lib/frameRate'
import { mulberry32, WORLD_D, WORLD_W } from '../lib/space'
import type { View } from './view'

type Shower = {
  drops: number
  /** The space the drops fall through, in world units. */
  box: [number, number, number]
  length: number
  width: number
  /** Units they fall in a second. */
  speed: number
}

/** All over the map, for a view from above. */
const WIDE: Shower = { drops: HANDHELD ? 1600 : 2600, box: [WORLD_W, 40, WORLD_D], length: 1.3, width: 0.035, speed: 44 }
/** Small drops around what the camera looks at, for a view from the ground. */
const NEAR: Shower = { drops: HANDHELD ? 1100 : 1800, box: [32, 15, 32], length: 0.3, width: 0.008, speed: 18 }
/** Height of the picture, in world units, over which the one takes the place of the other. */
const HANDOVER = [22, 44] as const

const VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uBox;
uniform vec3 uCentre;
uniform vec2 uHalfWorld;
uniform float uLength;
uniform float uWidth;
uniform float uSpeed;
uniform float uSlant;
uniform float uStepTime;
uniform float uPixel;
uniform float uAmount;
varying float vAlpha;
varying float vAlong;
void main() {
  // Blown the same way all over the map.
  vec3 fall = normalize(vec3(-uSlant, -1.0, uSlant * 0.55));
  float speed = uSpeed * (0.8 + 0.4 * aSeed.w);
  vec3 corner = vec3(uCentre.x - uBox.x * 0.5, 0.0, uCentre.z - uBox.z * 0.5);
  // Falls through the box again and again. It stays in place as the box moves along with the camera.
  vec3 spot = corner + mod(aSeed.xyz * uBox + fall * speed * uStepTime - corner, uBox);
  vec3 at = spot - fall * position.y * uLength;
  vec3 toEye = cameraPosition - at;
  float away = length(toEye);
  // Never thinner than a pixel, but fainter instead.
  float width = max(uWidth, uPixel * away);
  at += normalize(cross(fall, toEye)) * position.x * width;
  vec2 inside = step(abs(spot.xz), uHalfWorld);
  // As the rain starts or stops, drops come and go one after another, each of them gradually.
  float shown = smoothstep(aSeed.w, aSeed.w + 0.2, uAmount * 1.2) * inside.x * inside.y;
  vAlpha = shown * min(1.0, uWidth / width * 1.6) * smoothstep(3.0, 9.0, away);
  // Out of nothing at the top, and into nothing at the ground.
  float high = spot.y / uBox.y;
  vAlpha *= smoothstep(0.0, 0.12, high) * (1.0 - smoothstep(0.7, 1.0, high));
  vAlong = position.y;
  gl_Position = shown > 0.0 ? projectionMatrix * viewMatrix * vec4(at, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`

const FRAGMENT = /* glsl */ `
uniform float uNight;
uniform float uShown;
varying float vAlpha;
varying float vAlong;
void main() {
  // Soft at both ends, and see-through. Fainter by day, as it stands out more there.
  float body = smoothstep(0.0, 0.3, vAlong) * (1.0 - smoothstep(0.3, 1.0, vAlong)) * mix(0.9, 1.5, uNight);
  gl_FragColor = vec4(mix(vec3(0.72, 0.84, 0.92), vec3(0.20, 0.29, 0.40), uNight), clamp(vAlpha * body, 0.0, 1.0) * uShown);
}
`

function createShower({ drops, box, length, width, speed }: Shower, seed: number) {
  const random = mulberry32(seed)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.instanceCount = drops
  // One upright strip: x across it, y along it.
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: drops * 4 }, random), 4))
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uBox: { value: new THREE.Vector3(...box) },
      uCentre: { value: new THREE.Vector3() },
      uHalfWorld: { value: new THREE.Vector2(WORLD_W / 2, WORLD_D / 2) },
      uLength: { value: length },
      uWidth: { value: width },
      uSpeed: { value: speed },
      uPixel: { value: 0 },
      uShown: { value: 0 },
      uAmount: clayUniforms.uRain,
      uSlant: clayUniforms.uSlant,
      uStepTime: clayUniforms.uStepTime,
      uNight: clayUniforms.uNight,
    },
  })
  return { geometry, material }
}

/** Rain on the model. It falls on the campus only, not on the desk. */
export function Rain({ view }: { view: View }) {
  const showers = useMemo(() => ({ wide: createShower(WIDE, 71), near: createShower(NEAR, 72) }), [])
  const wide = useRef<THREE.Mesh>(null)
  const near = useRef<THREE.Mesh>(null)
  const size = useThree((state) => state.size)

  useEffect(
    () => () => {
      for (const { geometry, material } of Object.values(showers)) {
        geometry.dispose()
        material.dispose()
      }
    },
    [showers],
  )

  useFrame(({ camera }) => {
    const falling = clayUniforms.uRain.value > 0 ? (1 - view.flatness) * Math.min(1, clayUniforms.uRain.value * 4) : 0
    const far = THREE.MathUtils.smoothstep(frameCount.span, ...HANDOVER)
    const pixel = (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov) / 2)) / size.height
    const show = (mesh: THREE.Mesh | null, { material }: ReturnType<typeof createShower>, share: number) => {
      if (!mesh) return
      mesh.visible = share > 0.01
      material.uniforms.uShown.value = share
      material.uniforms.uPixel.value = pixel
    }
    show(wide.current, showers.wide, falling * far)
    show(near.current, showers.near, falling * (1 - far))
    showers.near.material.uniforms.uCentre.value.copy(view.focus)
  })

  return (
    <>
      {/* After the view from the windows, which is painted last of all that is solid. */}
      <mesh ref={wide} {...showers.wide} frustumCulled={false} renderOrder={12} visible={false} />
      <mesh ref={near} {...showers.near} frustumCulled={false} renderOrder={12} visible={false} />
    </>
  )
}
