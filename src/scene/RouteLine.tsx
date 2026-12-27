import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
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
      position.push(p.x + side.x * out, lift + Math.sin(a) * height, p.z + side.z * out)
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

/** A clay map pin with its tip on the ground. */
function createPin() {
  return merged([
    tinted(new THREE.SphereGeometry(1.25, 24, 16).translate(0, 3.5, 0), '#e4572e'),
    tinted(new THREE.ConeGeometry(1.06, 2.9, 24, 1, true).rotateX(Math.PI).translate(0, 1.45, 0), '#e4572e'),
    tinted(new THREE.SphereGeometry(0.56, 18, 12).translate(0, 3.7, 0.92), '#fffaf0'),
    tinted(new THREE.SphereGeometry(0.56, 18, 12).translate(0, 3.7, -0.92), '#fffaf0'),
  ])
}

function createStart() {
  return merged([
    tinted(new THREE.CylinderGeometry(1.25, 1.35, 0.3, 32).translate(0, 0.15, 0), '#ffffff'),
    tinted(new THREE.CylinderGeometry(0.8, 0.86, 0.36, 32).translate(0, 0.24, 0), PAINT),
  ])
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

/** The blue line to follow, with a disc where it starts and a pin where it ends. */
export function RouteLine({ route, still }: { route: Route; still: boolean }) {
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)
  const pin = useRef<THREE.Mesh>(null)
  const drawn = useRef(0)
  const reach = useMemo(() => ({ value: 0 }), [])

  const line = useMemo(() => {
    const points = route.line.map((p) => {
      const [x, z] = toWorld(p)
      return new THREE.Vector3(x, 0, z)
    })
    const length = points.reduce((sum, p, i) => (i > 0 ? sum + p.distanceTo(points[i - 1]) : 0), 0)
    const halfWidth = THREE.MathUtils.lerp(HALF_WIDTH[0], HALF_WIDTH[1], Math.min(1, length / LONG_WALK))
    const body = createRibbon(points, halfWidth, halfWidth * 0.7, 0.06)
    const edge = createRibbon(points, halfWidth * 1.42, 0.1, 0.05)
    return { ...body, halfWidth, edge: edge.geometry, dots: createDots(route.walks) }
  }, [route])
  const pinShape = useMemo(() => createPin(), [])
  const startShape = useMemo(() => createStart(), [])
  const blue = useMemo(() => createLineMaterial(reach), [reach])
  const clay = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    [],
  )
  const dotPaint = useMemo(() => new THREE.MeshStandardMaterial({ color: PAINT, emissive: PAINT, emissiveIntensity: 0.6, roughness: 0.85 }), [])
  const casing = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.18, side: THREE.DoubleSide }), [])

  useEffect(() => {
    drawn.current = still ? 1 : 0
    invalidate()
  }, [route, still, invalidate])

  useFrame((_, delta) => {
    if (drawn.current < 1) {
      drawn.current = Math.min(1, drawn.current + Math.min(delta, 1 / 24) / DRAW_SECONDS)
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    reach.value = easeOut(drawn.current) * (line.length + 0.1)
    if (pin.current) {
      // Drops in as the line arrives, and squashes a little on landing.
      const t = THREE.MathUtils.clamp((drawn.current - 0.62) / 0.38, 0, 1)
      const squash = Math.sin(t * Math.PI) * 0.16
      pin.current.visible = t > 0
      pin.current.position.y = (1 - t) ** 2 * 14
      pin.current.scale.set(1 + squash, 1 - squash, 1 + squash)
    }
  }, -1)

  useEffect(
    () => () => {
      line.geometry.dispose()
      line.edge.dispose()
      line.dots?.dispose()
    },
    [line],
  )
  useEffect(
    () => () => {
      for (const thing of [pinShape, startShape, blue, clay, dotPaint, casing]) thing.dispose()
    },
    [pinShape, startShape, blue, clay, dotPaint, casing],
  )

  const [sx, sz] = toWorld(route.start)
  const [ex, ez] = toWorld(route.end)
  return (
    <>
      <mesh geometry={line.edge} material={casing} />
      <mesh geometry={line.geometry} material={blue} castShadow />
      {line.dots && <mesh geometry={line.dots} material={dotPaint} />}
      <mesh geometry={startShape} material={clay} position={[sx, 0, sz]} scale={[line.halfWidth * 1.6, line.halfWidth * 2.9, line.halfWidth * 1.6]} castShadow />
      <mesh ref={pin} geometry={pinShape} material={clay} position={[ex, 0, ez]} castShadow />
    </>
  )
}
