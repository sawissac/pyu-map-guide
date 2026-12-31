import { Canvas } from '@react-three/fiber'
import { useMemo, useState, type Ref, type RefObject } from 'react'
import * as THREE from 'three'
import { LANDMARKS } from '../data/campus'
import type { MapPoint } from '../data/types'
import { onFoot, type Rider } from '../lib/character'
import { Culler } from '../lib/culling'
import { markerAnchors } from '../lib/markerLayout'
import type { MarkerNodes } from '../lib/markerNodes'
import { BUILDINGS } from '../lib/plainBuildings'
import { EXPLORE_DPR, MAX_DPR } from '../lib/frameRate'
import type { PhotoHandle } from '../lib/photo'
import type { Route } from '../lib/routes'
import type { DragMode, ShotId } from '../lib/shots'
import { toWorld } from '../lib/space'
import { TOWER_SPOTS } from '../lib/towers'
import { subjectFor } from '../lib/subjects'
import type { Theme } from '../lib/theme'
import { AddedBuildings } from './AddedBuildings'
import { AnimationClock } from './AnimationClock'
import { Backdrop } from './Backdrop'
import { BuildingPressAreas } from './BuildingPressAreas'
import { Buildings } from './Buildings'
import { BuildingSigns } from './BuildingSigns'
import { CameraRig } from './CameraRig'
import { Character } from './Character'
import { ConstructionSites } from './ConstructionSites'
import { Cars } from './Cars'
import { CinemaRenderer } from './CinemaRenderer'
import { Scenery } from './Scenery'
import { Chibis } from './Chibis'
import { Clouds } from './Clouds'
import { Culling } from './Culling'
import { Desk } from './Desk'
import { Fences } from './Fences'
import { Flattening } from './Flattening'
import { Birds } from './Birds'
import { Bridges } from './Bridges'
import { Roads } from './Roads'
import { Room } from './Room'
import { Flagpole } from './Flagpole'
import { Garden } from './Garden'
import { Grass } from './Grass'
import { Ground } from './Ground'
import { GroundPaint } from './GroundPaint'
import { LightRig } from './LightRig'
import { MarkerProjector } from './MarkerProjector'
import { Meadow } from './Meadow'
import { PaperMap } from './PaperMap'
import { ParkedCars } from './ParkedCars'
import { Parties } from './Parties'
import { PathPressArea } from './PathPressArea'
import { Rain } from './Rain'
import { PhotoCamera } from './PhotoCamera'
import { PhotoLens, type PhotoProps } from './PhotoLens'
import { Readiness } from './Readiness'
import { RouteLine, RouteWarmUp } from './RouteLine'
import { FrameTally } from './FrameTally'
import { SpeedGuard } from './SpeedGuard'
import { SportField } from './SportField'
import { Stores } from './Stores'
import { TowerPressAreas } from './TowerPressAreas'
import { Towers } from './Towers'
import { Trees } from './Trees'
import { Weather } from './Weather'
import { createView, type CameraHandle } from './view'

/**
 * Corners of every building with a code, which the flat map opens on. Without the faculty east of the highway, which
 * would leave the rest too small to read.
 */
const MAIN_CAMPUS: MapPoint[] = LANDMARKS.filter((l) => l.codes?.length)
  .flatMap((l) => BUILDINGS.filter((b) => l.footprints.includes(b.id)).flatMap((b) => b.points))
  .filter(([x]) => x < 1900)

type CampusStageProps = {
  /** Takes the zoom buttons' presses. */
  camera: Ref<CameraHandle>
  /** Takes the pictures of photo mode. */
  photographer: Ref<PhotoHandle>
  /** Null outside photo mode. */
  photo: PhotoProps | null
  shotId: ShotId
  /** The building the camera is on, or the tower. */
  buildingId: string | null
  /** Whether that building stands out from the others. */
  highlighted: boolean
  /** The building the flat map is framed on, if not on the whole campus. */
  flatOn: string | null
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
  /** Whether the masts answer the pointer. */
  towersPressable: boolean
  route: Route | null
  theme: Theme
  /** Told of towers and points as well. */
  onPressBuilding: (id: string) => void
  onHoverBuilding: (id: string | null) => void
  onReframe: () => void
  /** Whether the loading screen has lifted. */
  revealed: boolean
  /** Called once the first picture is there. */
  onDrawn: () => void
  /** Called once everything is loaded and runs smoothly. */
  onReady: () => void
}

export default function CampusStage({
  camera,
  photographer,
  photo,
  shotId,
  buildingId,
  flatOn,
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
  towersPressable,
  route,
  theme,
  onPressBuilding,
  onHoverBuilding,
  onReframe,
  revealed,
  onDrawn,
  onReady,
}: CampusStageProps) {
  const [view] = useState(createView)
  const flat = shotId === 'flat'
  const [culler] = useState(() => new Culler())
  // Kept here, because the Canvas goes back to the sharpness it is given each time this renders.
  const [sharpness, setSharpness] = useState(() => Math.min(MAX_DPR, window.devicePixelRatio))

  const anchors = useMemo(
    () => [
      ...markerAnchors(
        { markedIds, pointIds, route, showStops },
        (id) => subjectFor(id)?.roof,
        (at) => {
          const [x, z] = toWorld(at)
          return new THREE.Vector3(x, 0.8, z)
        },
      ),
      // Last, so that they give way to nothing and hide nothing.
      ...TOWER_SPOTS.flatMap(({ placeId }) => {
        const at = subjectFor(placeId)?.roof
        return at ? [{ id: placeId, at, raised: true }] : []
      }),
    ],
    [markedIds, pointIds, route, showStops],
  )

  // What a view from above is framed on: the walk, or on the flat map without one, a building or the main campus.
  const area = useMemo(() => {
    const points = route ? [route.start, ...route.line, route.end] : flat ? MAIN_CAMPUS : null
    if (!points) return null
    const corners = (!route && subjectFor(flatOn)?.corners) || points.map((p) => new THREE.Vector3(toWorld(p)[0], 0, toWorld(p)[1]))
    const box = new THREE.Box3().setFromPoints(corners)
    return { centre: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) }
  }, [flat, flatOn, route])

  return (
    <Canvas
      data-testid="campus-stage-canvas"
      // AnimationClock drives the frames, unless nothing moves by itself.
      frameloop={still ? 'demand' : 'never'}
      shadows="percentage"
      flat
      dpr={roaming ? Math.min(sharpness, EXPLORE_DPR) : sharpness}
      // The whole room is in sight.
      camera={{ fov: 20, near: 5, far: 2700, position: [0, 200, 300] }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
    >
      <Weather revealed={revealed} still={still} />
      <LightRig theme={theme} still={still} />
      <Backdrop />
      <Room />
      <Desk />
      <Ground />
      <Flattening view={view} flat={flat} still={still} />
      <PaperMap view={view} theme={theme} flat={flat} revealed={revealed} />
      {/* Never drawn, so they answer presses on the flat map too. */}
      <BuildingPressAreas onPress={onPressBuilding} onHover={onHoverBuilding} />
      {towersPressable && <TowerPressAreas onPress={onPressBuilding} onHover={onHoverBuilding} />}
      {pathsPressable && <PathPressArea onPress={onPressBuilding} onHover={onHoverBuilding} />}
      <Scenery view={view}>
        <GroundPaint />
        <Roads />
        <SportField />
        <Towers />
        <Stores />
        <Meadow culler={culler} />
        <Grass view={view} culler={culler} roaming={roaming} still={still} />
        <Buildings culler={culler} selectedId={highlighted ? buildingId : null} roaming={roaming} />
        <AddedBuildings roaming={roaming} />
        <BuildingSigns />
        <ConstructionSites />
        <Parties culler={culler} still={still} />
        <Trees culler={culler} />
        <Garden culler={culler} />
        <Fences culler={culler} />
        <Flagpole />
        <Bridges />
        <Cars />
        <ParkedCars culler={culler} />
        <Clouds view={view} />
        <Rain view={view} />
        <Birds />
      </Scenery>
      <Character rider={rider} roaming={roaming} view={view} />
      <AnimationClock view={view} still={still} />
      {photo && <Chibis view={view} still={still} />}
      {photo && <PhotoCamera view={view} flat={shotId === 'flat' && !roaming} still={still} />}
      <PhotoLens ref={photographer} view={view} photo={photo} still={still} />
      <CameraRig
        ref={camera}
        view={view}
        shotId={shotId}
        buildingId={buildingId}
        area={area}
        dragMode={dragMode}
        take={take}
        still={still}
        roaming={roaming}
        walking={onFoot(rider)}
        lent={photo !== null}
        revealed={revealed}
        onReframe={onReframe}
      />
      <Culling view={view} culler={culler} revealed={revealed} />
      <CinemaRenderer view={view} />
      <MarkerProjector view={view} nodes={markers} anchors={anchors} />
      {!revealed && <RouteWarmUp />}
      {route && <RouteLine route={route} still={still} />}
      {!still && <SpeedGuard view={view} onSharpness={setSharpness} />}
      <FrameTally />
      <Readiness onDrawn={onDrawn} onReady={onReady} />
    </Canvas>
  )
}
