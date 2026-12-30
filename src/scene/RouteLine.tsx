import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { bridgeHeight } from '../lib/bridges'
import { clayUniforms } from '../lib/clayMaterial'
import { merged, tinted } from '../lib/parts'
import type { Route } from '../lib/routes'
import { toWorld } from '../lib/space'

/** What the line is painted with. Deeper than BLUE, which sunlight and the film grade would wash out to sky blue. */
const PAINT = '#0a49c2'
/** Half the line's width, for a short walk and for one across the whole map, which is seen from farther off. */
const HALF_WIDTH = [0.5, 1.3]
const LONG_WALK = 170
/** Points around the line's rounded back. */
const RIBS = 8
const DRAW_SECONDS = 1.3

/** A round-backed ribbon lying on the road. aAlong counts world units from the start. */
function createRibbon(points: THREE.Vector3[], halfWidth: number, height: number, lift: number) {
  const position: number[] = []
  const along: number[] = []
  const index: number[] = []
  let walked = 0
  points.forEach((p, i) => {
    const before = points[Math.max(0, i - 1)]
    const after = points[Math.min(points.length - 1, i + 1)]
    const heading = after.clone().sub(before).setY(0).normalize()
    const side = new THREE.Vector3(-heading.z, 0, heading.x)
    if (i > 0) walked += p.distanceTo(before)
    for (let k = 0; k <= RIBS; k++) {
      const a = (k / RIBS) * Math.PI
      const out = Math.cos(a) * halfWidth
      position.push(p.x + side.x * out, p.y + lift + Math.sin(a) * height, p.z + side.z * out)
      along.push(walked)
      if (i > 0 && k > 0) {
        const here = i * (RIBS + 1) + k
        const back = here - RIBS - 1
        index.push(back - 1, back, here, back - 1, here, here - 1)
      }
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return { geometry, length: walked }
}

/** Stepping stones between a door and the road. */
function createDots(walks: Route['walks']) {
  const dots = walks.flatMap(([a, b]) => {
    const from = new THREE.Vector3(toWorld(a)[0], 0, toWorld(a)[1])
    const to = new THREE.Vector3(toWorld(b)[0], 0, toWorld(b)[1])
    const count = Math.max(1, Math.round(from.distanceTo(to) / 1.15))
    return Array.from({ length: count }, (_, i) => {
      const p = from.clone().lerp(to, (i + 0.5) / count)
      return tinted(new THREE.SphereGeometry(0.34, 12, 8).scale(1, 0.7, 1).translate(p.x, 0.22, p.z), '#ffffff')
    })
  })
  return dots.length > 0 ? merged(dots) : null
}

/** A flat round plate with its top at `top`. */
function createPlate(radius: number, top: number) {
  return new THREE.CylinderGeometry(radius, radius * 1.05, top, 40).translate(0, top / 2, 0)
}

/** Blue that keeps its colour in shade and at night, with light running towards the destination. */
function createLineMaterial(reach: { value: number }) {
  const material = new THREE.MeshStandardMaterial({ color: PAINT, emissive: PAINT, emissiveIntensity: 0.6, roughness: 0.85, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uReach = reach
    shader.uniforms.uStepTime = clayUniforms.uStepTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAlong;\nvarying float vAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = aAlong;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlong;\nuniform float uReach;\nuniform float uStepTime;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vAlong > uReach) discard;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float pulse = fract((vAlong - uStepTime * 7.0) / 13.0);
        totalEmissiveRadiance += vec3(0.05, 0.20, 0.42) * smoothstep(0.45, 0.78, pulse) * (1.0 - smoothstep(0.78, 1.0, pulse));`,
      )
  }
  material.customProgramCacheKey = () => 'route-line'
  return material
}

const easeOut = (t: number) => 1 - (1 - t) ** 3

/*
 * The paints are made once and kept for as long as the page is open. Letting them go with each route threw their shaders
 * away, and the map stuttered while the next route built them again.
 */
/** How far along the line is drawn, in world units. */
const reach = { value: 0 }
const BLUE_LINE = createLineMaterial(reach)
const DOT_PAINT = new THREE.MeshStandardMaterial({ color: PAINT, emissive: PAINT, emissiveIntensity: 0.6, roughness: 0.85 })
const CASING = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.18, side: THREE.DoubleSide })
// Among the transparent things only so that it can come after the flat map, which is laid over everything else.
for (const paint of [BLUE_LINE, DOT_PAINT, CASING]) {
  paint.transparent = true
  paint.forceSinglePass = true
}
/** After the flat map. */
const ORDER = 2
const PLATES = { rim: createPlate(1.25, 0.3), fill: createPlate(0.98, 0.42), middle: createPlate(0.46, 0.47) }
/** A triangle without any size. It has normals, as the line has, since a shader without them is another one. */
const NOTHING = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3))
  .setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3))

/** Draws nothing with each paint of the route, so that their shaders are built behind the loading screen. */
export function RouteWarmUp() {
  return [BLUE_LINE, DOT_PAINT, CASING].map((material) => (
    <mesh key={material.uuid} geometry={NOTHING} material={material} frustumCulled={false} castShadow />
  ))
}

/** The blue line to follow, with a disc at both ends. */
export function RouteLine({ route, still }: { route: Route; still: boolean }) {
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)
  const drawn = useRef(0)
  const end = useRef<THREE.Group>(null)

  const line = useMemo(() => {
    const corners = route.line.map((p) => {
      const [x, z] = toWorld(p)
      return new THREE.Vector3(x, 0, z)
    })
    // Cut into short steps, so that the line goes up and over the bridges.
    const points = corners.flatMap((to, i) => {
      if (i === 0) return [to]
      const from = corners[i - 1]
      const steps = Math.max(1, Math.ceil(from.distanceTo(to) / 0.3))
      return Array.from({ length: steps }, (_, k) => from.clone().lerp(to, (k + 1) / steps))
    })
    for (const point of points) point.y = bridgeHeight(point.x, point.z)
    const length = points.reduce((sum, p, i) => (i > 0 ? sum + p.distanceTo(points[i - 1]) : 0), 0)
    const halfWidth = THREE.MathUtils.lerp(HALF_WIDTH[0], HALF_WIDTH[1], Math.min(1, length / LONG_WALK))
    const body = createRibbon(points, halfWidth, halfWidth * 0.7, 0.06)
    const edge = createRibbon(points, halfWidth * 1.42, 0.1, 0.05)
    return { ...body, halfWidth, edge: edge.geometry, dots: createDots(route.walks) }
  }, [route])

  // Before the next frame, or it would show the new line whole for an instant.
  useLayoutEffect(() => {
    drawn.current = still ? 1 : 0
    reach.value = still ? line.length + 0.1 : 0
    if (end.current) end.current.visible = still
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [line, still, gl, invalidate])

  useFrame((_, delta) => {
    if (drawn.current < 1) {
      drawn.current = Math.min(1, drawn.current + Math.min(delta, 1 / 24) / DRAW_SECONDS)
      // The shadows follow at their usual pace. Redrawing them every frame as well made weaker devices stutter.
      invalidate()
    }
    reach.value = easeOut(drawn.current) * (line.length + 0.1)
    if (end.current) {
      // Grows as the line arrives.
      const t = easeOut(THREE.MathUtils.clamp((drawn.current - 0.62) / 0.38, 0, 1))
      end.current.visible = t > 0
      end.current.scale.setScalar(Math.max(t, 0.001))
    }
  }, -1)

  useEffect(
    () => () => {
      line.geometry.dispose()
      line.edge.dispose()
      line.dots?.dispose()
      // The line's shadow goes with it.
      gl.shadowMap.needsUpdate = true
    },
    [line, gl],
  )

  // On the road, clear of the walls. Dots lead on to the doors.
  const [sx, sz] = toWorld(route.line[0])
  const [ex, ez] = toWorld(route.line[route.line.length - 1])
  const discScale: [number, number, number] = [line.halfWidth * 2.1, line.halfWidth * 2.9, line.halfWidth * 2.1]
  return (
    <>
      <mesh renderOrder={ORDER} geometry={line.edge} material={CASING} />
      <mesh renderOrder={ORDER} geometry={line.geometry} material={BLUE_LINE} castShadow />
      {line.dots && <mesh renderOrder={ORDER} geometry={line.dots} material={DOT_PAINT} />}
      {/* The start has a white middle, the destination is filled in. */}
      <group position={[sx, 0, sz]} scale={discScale}>
        <mesh renderOrder={ORDER} geometry={PLATES.rim} material={CASING} castShadow />
        <mesh renderOrder={ORDER} geometry={PLATES.fill} material={DOT_PAINT} />
        <mesh renderOrder={ORDER} geometry={PLATES.middle} material={CASING} />
      </group>
      <group ref={end} position={[ex, 0, ez]}>
        <group scale={discScale}>
          <mesh renderOrder={ORDER} geometry={PLATES.rim} material={CASING} castShadow />
          <mesh renderOrder={ORDER} geometry={PLATES.fill} material={DOT_PAINT} />
        </group>
      </group>
    </>
  )
}
