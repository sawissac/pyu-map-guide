import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef } from 'react'
import * as THREE from 'three'
import type { PartyThemeId } from '../../data/parties'
import type { MapPoint } from '../../data/types'
import { createAddedHouse } from '../../lib/addedHouse'
import type { AddedPlot } from '../../lib/addedPlots'
import { createBuildingModel } from '../../lib/buildingGeometry'
import { clayUniforms, createClayMaterial } from '../../lib/clayMaterial'
import { Culler } from '../../lib/culling'
import { joinPlans, planParty, type PartyScene, type PartySpot } from '../../lib/partyPlan'
import { BUILDINGS } from '../../lib/plainBuildings'
import { cutLine, lengthOf, stretchOf } from '../../lib/roadStretch'
import { SCALE, toWorld } from '../../lib/space'
import type { Theme } from '../../lib/theme'
import { Bridges } from '../../scene/Bridges'
import { Ground } from '../../scene/Ground'
import { GroundPaint } from '../../scene/GroundPaint'
import { PartyPeople } from '../../scene/PartyPeople'
import { PartyPieces } from '../../scene/PartyPieces'
import { Roads } from '../../scene/Roads'
import { SportField } from '../../scene/SportField'

/** A building that was added in the dashboard, near enough to be in the picture. */
export type AddedNeighbour = { id: string; plot: AddedPlot }

type PartyStageProps = {
  spot: PartySpot
  /** Null until one is chosen. The place then shows as it is on any other day. */
  party: PartyThemeId | null
  added: AddedNeighbour[]
  theme: Theme
  /** Nothing moves by itself. */
  still: boolean
}

/** How far around the picture its neighbours are shown, and the most of a long road that fits in it. In world units. */
const AROUND = 8
const WIDEST = 13
/** Seconds that a party takes to come up out of the ground. */
const RISE = 0.7

/** Where the camera starts, as a turn from the south. */
const ASKEW = -0.46
/** How far the middle of the picture is from that of a building to where its party has its centrepiece. */
const LEAN = 0.6

/** Middle of the picture on the ground, how far it reaches from there, and the side to look from. The same for every party, so that trying another leaves the camera alone. */
function frameOf(spot: PartySpot): { centre: [number, number]; reach: number; side: number } {
  if (!('road' in spot)) {
    const plan = planParty(spot, 'birthday')
    if (!plan) return { centre: toWorld(spot.at ?? [0, 0]), reach: 6, side: ASKEW }
    const { centre, reach, stage } = plan
    // A building stands in the way of what is behind it.
    const away = [stage[0] - centre[0], stage[1] - centre[1]]
    // Most of the people are at the centrepiece, so the picture leans towards it.
    return { centre: [centre[0] + away[0] * LEAN, centre[1] + away[1] * LEAN], reach, side: ASKEW + (Math.hypot(away[0], away[1]) > 1 ? Math.atan2(away[0], away[1]) : 0) }
  }
  const line = stretchOf(spot)
  // On the road itself, however much it bends.
  const [middle = spot.at] = cutLine(line, lengthOf(line) / 2, Infinity)
  return { centre: toWorld(middle), reach: Math.min(WIDEST, lengthOf(line) * SCALE * 0.5 + 2), side: ASKEW }
}

/** The buildings in the picture. */
function Houses({ centre, reach, added }: { centre: [number, number]; reach: number; added: AddedNeighbour[] }) {
  const [x, z] = centre
  const key = JSON.stringify(added)
  const models = useMemo(() => {
    const near = (points: MapPoint[]) => points.some((p) => Math.hypot(toWorld(p)[0] - x, toWorld(p)[1] - z) < reach + AROUND)
    return [
      ...BUILDINGS.filter((b) => near(b.points)).flatMap((b) => createBuildingModel(b.id) ?? []),
      ...added.filter(({ plot }) => near(plot.walls)).map(({ id, plot }) => createAddedHouse({ id, name: '', detail: '', use: 'hall', footprints: [], roofColor: '#7d97a0' }, plot)),
    ]
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [x, z, reach, key])
  const material = useMemo(() => createClayMaterial({ variant: 'building', vertexColors: true, roughness: 0.6 }), [])
  useEffect(() => () => models.forEach((model) => model.dispose()), [models])
  useEffect(() => () => material.dispose(), [material])
  return models.map((geometry) => <mesh key={geometry.uuid} geometry={geometry} material={material} castShadow receiveShadow />)
}

/** Comes up out of the ground, a little too far at first. */
function Rising({ scene: { copies, guests }, still }: { scene: PartyScene; still: boolean }) {
  const culler = useMemo(() => new Culler(), [])
  const group = useRef<THREE.Group>(null)
  const age = useRef(0)
  useFrame((_, delta) => {
    if (!group.current || age.current >= RISE) return
    age.current = still ? RISE : age.current + Math.min(delta, 0.05)
    const t = Math.min(1, age.current / RISE) - 1
    group.current.scale.y = Math.max(0.01, 1 + 2.4 * t ** 3 + 1.4 * t ** 2)
  })
  return (
    <group ref={group} scale-y={0.01}>
      <PartyPieces copies={copies} culler={culler} />
      <PartyPeople guests={guests} culler={culler} still={still} />
    </group>
  )
}

function Lights({ centre, reach, theme }: { centre: [number, number]; reach: number; theme: Theme }) {
  const sun = useRef<THREE.DirectionalLight>(null)
  const scene = useThree((state) => state.scene)
  const night = theme === 'dark'
  useLayoutEffect(() => {
    const light = sun.current
    if (!light) return
    light.position.set(centre[0] - 26, 34, centre[1] + 20)
    light.target.position.set(centre[0], 0, centre[1])
    scene.add(light.target)
    clayUniforms.uSunDir.value.copy(light.position).sub(light.target.position).normalize()
    clayUniforms.uNight.value = night ? 1 : 0
    const { camera } = light.shadow
    camera.left = camera.bottom = -reach - 6
    camera.right = camera.top = reach + 6
    camera.near = 5
    camera.far = 110
    camera.updateProjectionMatrix()
    return () => {
      scene.remove(light.target)
    }
  }, [centre, night, reach, scene])
  return (
    <>
      <color attach="background" args={[night ? '#1a2230' : '#cfe3e6']} />
      <directionalLight ref={sun} color={night ? '#b9cbea' : '#ffe6c4'} intensity={night ? 1.7 : 3} castShadow shadow-mapSize={[2048, 2048]} shadow-normalBias={0.06} shadow-bias={-0.0005} />
      <hemisphereLight color={night ? '#5f7f96' : '#cfe4ea'} groundColor={night ? '#2f3a44' : '#8d8064'} intensity={1.5} />
    </>
  )
}

/** The camera, which goes slowly round the place. Another place has it back where it starts. */
function Eye({ centre: [x, z], reach, side, still }: { centre: [number, number]; reach: number; side: number; still: boolean }) {
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  useLayoutEffect(() => {
    const far = 6 + reach * 1.9
    camera.position.set(x + Math.sin(side) * far * 0.8, far * 0.62, z + Math.cos(side) * far * 0.8)
    controls.current?.target.set(x, 1, z)
    controls.current?.update()
    invalidate()
  }, [camera, invalidate, reach, side, x, z])
  return <OrbitControls ref={controls} enablePan={false} enableZoom={false} autoRotate={!still} autoRotateSpeed={0.7} minPolarAngle={0.3} maxPolarAngle={1.35} />
}

/** Moves the time that lights, flags and people go by, and draws the picture. */
function Drawing({ still }: { still: boolean }) {
  useFrame((_, delta) => {
    if (!still) clayUniforms.uStepTime.value += Math.min(delta, 0.05)
  })
  // The pieces of a party sort themselves after everything has moved, and with that the canvas leaves drawing to us.
  useFrame(({ gl, scene, camera }) => gl.render(scene, camera), 1)
  return null
}

/** The place on the 3D model as students will see it, to turn around with a drag. */
export default function PartyStage({ spot, party, added, theme, still }: PartyStageProps) {
  const key = JSON.stringify(spot)
  // By what they are made from, as the campus is read anew after every change.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const { centre, reach, side } = useMemo(() => frameOf(spot), [key])
  const scene = useMemo(() => {
    const plan = party && planParty(spot, party)
    return plan ? joinPlans([plan]) : null
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, party])
  return (
    <Canvas
      data-testid="party-stage-canvas"
      frameloop={still ? 'demand' : 'always'}
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: 30, near: 0.5, far: 400 }}
    >
      <Lights centre={centre} reach={reach} theme={theme} />
      <Ground />
      <GroundPaint />
      <Roads />
      <SportField />
      <Bridges />
      <Houses centre={centre} reach={reach} added={added} />
      {scene && <Rising key={`${key} ${party}`} scene={scene} still={still} />}
      <Drawing still={still} />
      <Eye centre={centre} reach={reach} side={side} still={still} />
    </Canvas>
  )
}
