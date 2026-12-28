import { Canvas } from '@react-three/fiber'
import { useMemo, useState, type RefObject } from 'react'
import * as THREE from 'three'
import type { Rider } from '../lib/character'
import { Culler } from '../lib/culling'
import type { MarkerNodes } from '../lib/markerNodes'
import { EXPLORE_DPR, MAX_DPR } from '../lib/frameRate'
import { JUNCTIONS, junctionsAlong, type Route } from '../lib/routes'
import type { DragMode, ShotId } from '../lib/shots'
import { toWorld } from '../lib/space'
import { subjectFor } from '../lib/subjects'
import type { Theme } from '../lib/theme'
import { AnimationClock } from './AnimationClock'
import { Backdrop } from './Backdrop'
import { BuildingPressAreas } from './BuildingPressAreas'
import { Buildings } from './Buildings'
import { BuildingSigns } from './BuildingSigns'
import { CameraRig } from './CameraRig'
import { Character } from './Character'
import { Cars } from './Cars'
import { CinemaRenderer } from './CinemaRenderer'
import { Screenshot } from './Screenshot'
import { Clouds } from './Clouds'
import { Culling } from './Culling'
import { Desk } from './Desk'
import { Fences } from './Fences'
import { Birds } from './Birds'
import { Bridges } from './Bridges'
import { Flagpole } from './Flagpole'
import { Garden } from './Garden'
import { Ground } from './Ground'
import { GroundPaint } from './GroundPaint'
import { LightRig } from './LightRig'
import { MarkerProjector } from './MarkerProjector'
import { Meadow } from './Meadow'
import { ParkedCars } from './ParkedCars'
import { PathPressArea } from './PathPressArea'
import { Readiness } from './Readiness'
import { RouteLine } from './RouteLine'
import { FrameTally } from './FrameTally'
import { SpeedGuard } from './SpeedGuard'
import { SportField } from './SportField'
import { Stores } from './Stores'
import { Trees } from './Trees'
import { createView } from './view'

type CampusStageProps = {
  shotId: ShotId
  /** The building the camera is on. */
  buildingId: string | null
  /** Whether that building stands out from the others. */
  highlighted: boolean
  dragMode: DragMode
  /** Changes whenever a shot is asked for, even the current one. */
  take: number
  still: boolean
  /** Whether someone is out exploring, with the camera behind them. */
  roaming: boolean
  rider: Rider
  markers: RefObject<MarkerNodes>
  /** Landmarks with a marker on screen. */
  markedIds: string[]
  /** Junctions with a marker on screen. */
  pointIds: string[]
  /** Whether the junctions along the route show their names. */
  showStops: boolean
  /** Whether a press on a path picks the junction nearest to it. */
  pathsPressable: boolean
  route: Route | null
  theme: Theme
  onPressBuilding: (id: string) => void
  onHoverBuilding: (id: string | null) => void
  onReframe: () => void
  /** Whether the loading screen has lifted. */
  revealed: boolean
  /** Called once everything is loaded and runs smoothly. */
  onReady: () => void
}

export default function CampusStage({
  shotId,
  buildingId,
  highlighted,
  dragMode,
  take,
  still,
  roaming,
  rider,
  markers,
  markedIds,
  pointIds,
  showStops,
  pathsPressable,
  route,
  theme,
  onPressBuilding,
  onHoverBuilding,
  onReframe,
  revealed,
  onReady,
}: CampusStageProps) {
  const [view] = useState(createView)
  const [culler] = useState(() => new Culler())
  // Kept here, because the Canvas goes back to the sharpness it is given each time this renders.
  const [sharpness, setSharpness] = useState(() => Math.min(MAX_DPR, window.devicePixelRatio))

  const anchors = useMemo(() => {
    const spot = ([x, z]: [number, number]) => new THREE.Vector3(x, 0.8, z)
    const roofs = markedIds.flatMap((id) => {
      const roof = subjectFor(id)?.roof
      return roof ? [{ id, at: roof, raised: true }] : []
    })
    // Along a route, its two ends come first and its stops next. Other buildings only show where that leaves room.
    const following = showStops && route
    const isMain = ({ id }: { id: string }) => !following || id === route.from || id === route.to
    return [
      ...roofs.filter(isMain),
      // Where stops crowd together, the ones with a turn matter most.
      ...(following ? junctionsAlong(route) : [])
        .sort((a, b) => Number(a.turn === 'straight') - Number(b.turn === 'straight'))
        .map(({ id, at }) => ({ id: `stop-${id}`, at: spot(toWorld(at)), crowded: 'hide' as const })),
      ...roofs.filter((roof) => !isMain(roof)).map((roof) => ({ ...roof, crowded: 'hide' as const })),
      ...JUNCTIONS.filter((j) => pointIds.includes(j.id)).map(({ id, at }) => ({ id, at: spot(toWorld(at)), crowded: 'dot' as const })),
    ]
  }, [markedIds, pointIds, route, showStops])

  const area = useMemo(() => {
    if (!route) return null
    const box = new THREE.Box3().setFromPoints(
      [route.start, ...route.line, route.end].map((p) => new THREE.Vector3(toWorld(p)[0], 0, toWorld(p)[1])),
    )
    return { centre: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) }
  }, [route])

  return (
    <Canvas
      data-testid="campus-stage-canvas"
      // AnimationClock drives the frames, unless nothing moves by itself.
      frameloop={still ? 'demand' : 'never'}
      shadows="percentage"
      flat
      dpr={roaming ? Math.min(sharpness, EXPLORE_DPR) : sharpness}
      camera={{ fov: 20, near: 5, far: 1600, position: [0, 200, 300] }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
    >
      <LightRig theme={theme} still={still} />
      <Backdrop />
      <Desk />
      <Ground />
      <GroundPaint />
      <SportField />
      <Stores />
      <Meadow culler={culler} />
      <Buildings culler={culler} selectedId={highlighted ? buildingId : null} />
      <BuildingPressAreas onPress={onPressBuilding} onHover={onHoverBuilding} />
      {pathsPressable && <PathPressArea onPress={onPressBuilding} onHover={onHoverBuilding} />}
      <Trees culler={culler} />
      <Garden culler={culler} />
      <Fences culler={culler} />
      <Flagpole />
      <Bridges />
      <BuildingSigns />
      <Cars />
      <ParkedCars culler={culler} />
      <Clouds />
      <Birds />
      <Character rider={rider} roaming={roaming} view={view} />
      <AnimationClock view={view} still={still} />
      <CameraRig
        view={view}
        shotId={shotId}
        buildingId={buildingId}
        area={area}
        dragMode={dragMode}
        take={take}
        still={still}
        roaming={roaming}
        revealed={revealed}
        onReframe={onReframe}
      />
      <Culling view={view} culler={culler} revealed={revealed} />
      <CinemaRenderer view={view} />
      <Screenshot />
      <MarkerProjector nodes={markers} anchors={anchors} />
      {route && <RouteLine route={route} still={still} />}
      {!still && <SpeedGuard view={view} onSharpness={setSharpness} />}
      <FrameTally />
      <Readiness onReady={onReady} />
    </Canvas>
  )
}
