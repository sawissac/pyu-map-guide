import {
  IconArrowsMove,
  IconBallFootball,
  IconBuildings,
  IconCalendarEvent,
  IconCamera,
  IconHelp,
  IconMap2,
  IconMinus,
  IconMoon,
  IconPlus,
  IconRotateClockwise,
  IconRoute,
  IconStackFront,
  IconSun,
  IconTag,
  IconX,
  IconZoomIn,
  type TablerIcon,
} from '@tabler/icons-react'
import { invalidate } from '@react-three/fiber'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Rider } from './lib/character'
import './App.css'
import { ActivityPanel } from './components/ActivityPanel'
import { BuildingDetails } from './components/BuildingDetails'
import { TowerMarker } from './components/TowerMarker'
import { TitleCard } from './components/TitleCard'
import { BuildingMarker } from './components/BuildingMarker'
import { BuildingPanel } from './components/BuildingPanel'
import { FpsCounter } from './components/FpsCounter'
import { PillGroup } from './components/PillGroup'
import { PointMarker } from './components/PointMarker'
import { RoamControls } from './components/RoamControls'
import { RoamHelp } from './components/RoamHelp'
import { ScreenshotPreview } from './components/ScreenshotPreview'
import { askForPicture } from './lib/screenshot'
import { TOWER_SPOTS } from './lib/towers'
import { RoutePanel, type MapType, type RouteEnd } from './components/RoutePanel'
import { StageBoundary } from './components/StageFallback'
import { StageLoading } from './components/StageLoading'
import { StopMarker } from './components/StopMarker'
import { Toast, type ToastMessage } from './components/Toast'
import { ToolButton } from './components/ToolButton'
import type { Activity } from './data/activities'
import { CAMPUS_NAME, type Landmark } from './data/campus'
import { useCampusData, walkBetween } from './lib/campusData'
import type { MarkerNodes } from './lib/markerNodes'
import { JUNCTIONS, junctionsAlong } from './lib/routes'
import { toggleSaved, useSavedPlaces } from './lib/savedPlaces'
import { mapUnder, useDragThrough } from './lib/dragThrough'
import { SHOTS, type DragMode, type ShotId } from './lib/shots'
import type { CameraHandle } from './scene/view'
import { setTheme, useTheme } from './lib/theme'

const CampusStage = lazy(() => import('./scene/CampusStage'))

/** How much one press of a zoom button brings the flat map nearer. */
const ZOOM_STEP = 1.5

/** Building shown when Close-up is asked for before any has been picked. */
const CLOSE_UP_DEFAULT = 'pc'

const SHOT_ICONS: Partial<Record<ShotId, TablerIcon>> = {
  campus: IconMap2,
  closeup: IconZoomIn,
  above: IconStackFront,
}

/** Shots people can pick by hand. The route has its own, which comes with it. */
const VIEWS = SHOTS.flatMap(({ id, label }) => {
  const icon = SHOT_ICONS[id]
  return icon ? [{ id, label, icon }] : []
})

const DRAG_MODES: { id: DragMode; label: string; icon: TablerIcon }[] = [
  { id: 'rotate', label: 'Rotate', icon: IconRotateClockwise },
  { id: 'move', label: 'Move', icon: IconArrowsMove },
]

/** Below this the sidebar comes up over the model, so it folds once a building is picked. */
const narrowQuery = window.matchMedia('(max-width: 720px)')

/** The frame counter is for checking speed while developing. The built site leaves it out. */
const SHOWS_FPS = import.meta.env.DEV

/** Wide enough for the whole map beside an open panel. */
const roomyQuery = window.matchMedia('(min-width: 1080px) and (orientation: landscape)')

/** Whether the map can be shown clear of the open route panel: beside it, or on a phone above it. */
const hasRoom = () => roomyQuery.matches || narrowQuery.matches
function subscribeToWidth(onChange: () => void) {
  narrowQuery.addEventListener('change', onChange)
  return () => narrowQuery.removeEventListener('change', onChange)
}
const isNarrow = () => narrowQuery.matches

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribeToMotion(onChange: () => void) {
  motionQuery.addEventListener('change', onChange)
  return () => motionQuery.removeEventListener('change', onChange)
}

type Panel = 'buildings' | 'route' | 'activity'

let messages = 0

export default function App() {
  const [ready, setReady] = useState(false)
  const [shotId, setShotId] = useState<ShotId>('campus')
  const [buildingId, setBuildingId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [dragMode, setDragMode] = useState<DragMode>('move')
  /** Whether someone is out exploring. */
  const [roaming, setRoaming] = useState(false)
  const [rider, setRider] = useState<Rider>('ball')
  /** Whether the instructions are open. They open by themselves each time someone sets out. */
  const [helping, setHelping] = useState(false)
  /** The screenshot just taken, while it is being looked at. */
  const [picture, setPicture] = useState<Blob | null>(null)
  /** Bumped on every request, so asking for the current shot again re-frames it. */
  const [take, setTake] = useState(0)
  /** Whether the picture is none of the views on the buttons. The opening one is closer than the whole campus. */
  const [reframed, setReframed] = useState(true)
  const [showCodes, setShowCodes] = useState(true)
  /** On a phone, the building sidebar folds down to the picked building. */
  const [listFolded, setListFolded] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [ends, setEnds] = useState<Record<RouteEnd, string | null>>({ from: null, to: null })
  const [choosing, setChoosing] = useState<RouteEnd | null>('from')
  /** Which map walks are shown on. It stays as picked while the page is open. */
  const [mapType, setMapType] = useState<MapType>('3d')
  const camera = useRef<CameraHandle>(null)
  /** The building whose details are popped up. */
  const [detailsId, setDetailsId] = useState<string | null>(null)
  /** The room its details open on, if one was searched for. */
  const [wantedRoom, setWantedRoom] = useState<string>()
  /** The activity last pressed in the list, or on the map. */
  const [activityId, setActivityId] = useState<string | null>(null)
  /** On a phone, the directions fold down to a small bar, which leaves the map free. */
  const [folded, setFolded] = useState(false)
  const [problem, setProblem] = useState<{ id: number; text: string } | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const markers = useRef<MarkerNodes>(new Map())
  /** The view a building was picked from, and whether the sidebar was open there. Letting the building go leads back. */
  const origin = useRef<{ shotId: ShotId; listed: boolean }>({ shotId: 'campus', listed: false })
  const panelButtons = useRef<Partial<Record<Panel, HTMLButtonElement | null>>>({})
  const still = useSyncExternalStore(subscribeToMotion, () => motionQuery.matches)
  const dragThrough = useDragThrough()
  const theme = useTheme()
  const savedIds = useSavedPlaces()

  const data = useCampusData()
  const { landmarks, activities } = data
  const isShown = (id: string) => landmarks.some((l) => l.id === id) || JUNCTIONS.some((j) => j.id === id)

  const route = useMemo(() => (ends.from && ends.to ? walkBetween(data, ends.from, ends.to) : null), [data, ends])
  const routing = panel === 'route'
  /** The flat map, a drawn map laid on the board and seen from straight above, is only there for directions. */
  const flat = routing && mapType === '2d'
  const narrow = useSyncExternalStore(subscribeToWidth, isNarrow)
  /** On a phone the sidebar buttons ride in the pill of camera views, wherever that pill is showing. */
  const docked = narrow && !flat && !roaming
  /** Shows over its building, while the list is open and the camera is still on it. */
  const shownActivity = activities.find((a) => panel === 'activity' && a.id === activityId && a.landmarkId === buildingId)
  /** While an activity shows, its building has the only marker on the map. */
  const onlyId = shownActivity ? buildingId : null
  /** Beside directions, buildings show no more than their codes. Any building can still be pressed on the model. */
  const markedIds = useMemo(() => (onlyId ? [onlyId] : landmarks.filter((l) => !routing || l.codes?.length).map((l) => l.id)), [landmarks, onlyId, routing])
  /** Every point is on the map while an end is being chosen. After that, only the chosen ones are. */
  const choosingOnMap = routing && choosing !== null
  const pointIds = useMemo(
    () => JUNCTIONS.map((j) => j.id).filter((id) => choosingOnMap || (route && (id === route.from || id === route.to))),
    [choosingOnMap, route],
  )
  const activeIds = route || routing ? [ends.from, ends.to] : [buildingId]

  const frame = useCallback((id: ShotId) => {
    // Any view of the map takes the camera back from the ball.
    setRoaming(false)
    setShotId(id)
    setReframed(false)
    setTake((n) => n + 1)
  }, [])

  const say = (text: string) => setToast({ id: (messages += 1), text })

  /** Call before moving to a close-up. Going from one close-up to the next keeps the view they all started from. */
  const rememberView = useCallback(() => {
    if (shotId !== 'closeup') origin.current = { shotId: shotId === 'above' ? 'above' : 'campus', listed: panel === 'buildings' }
  }, [panel, shotId])

  const pickShot = useCallback(
    (id: ShotId) => {
      // Whole campus starts over. From above keeps the picked building, to show where it is.
      if (id === 'campus') {
        setBuildingId(null)
        setPanel((current) => (current === 'buildings' ? null : current))
      }
      if (id === 'closeup') {
        rememberView()
        setBuildingId((current) => current ?? (landmarks.find((l) => l.id === CLOSE_UP_DEFAULT) ?? landmarks[0]).id)
      }
      // The list helps to go to the next building. On a phone it would cover the map.
      if (id !== 'campus' && !narrowQuery.matches) setPanel((current) => current ?? 'buildings')
      frame(id)
    },
    [frame, landmarks, rememberView],
  )

  /** Picks a building, from the sidebar or the model, and shows it in the sidebar. Picking the same one again goes back to how it was. */
  const toggleBuilding = (id: string) => {
    if (id === buildingId) {
      setBuildingId(null)
      if (shotId !== 'closeup') {
        frame(shotId)
        return
      }
      // Whole campus is always shown without the sidebar. On a phone, it was only there for the building.
      if (panel === 'buildings' && (origin.current.shotId === 'campus' || !origin.current.listed || narrowQuery.matches)) closePanel()
      frame(origin.current.shotId)
    } else {
      rememberView()
      setBuildingId(id)
      setPanel('buildings')
      setListFolded(true)
      frame('closeup')
    }
  }

  /** Picks a building in the list. Where a room was searched for, its details open on the floor of that room. */
  const pickListed = (id: string, room?: string) => {
    if (!room || id !== buildingId) toggleBuilding(id)
    if (!room) return
    setWantedRoom(room)
    setDetailsId(id)
  }

  /** Flies to where an activity is, with the list of activities beside it. */
  const pickActivity = (activity: Activity) => {
    // As with a building, a tap while rolling would throw the camera off the ball.
    if (roaming) return
    rememberView()
    setActivityId(activity.id)
    setBuildingId(activity.landmarkId)
    setPanel('activity')
    frame('closeup')
  }

  /** Fills in the end being chosen, then moves on to the other one if it is still open. */
  const pickEnd = (id: string) => {
    const end = choosing ?? 'to'
    const other: RouteEnd = end === 'from' ? 'to' : 'from'
    if (ends[other] === id) {
      setProblem({
        id: (messages += 1),
        text: end === 'to' ? 'You are starting there already. Choose a different destination.' : 'That is where you are going. Choose a different start.',
      })
      return
    }
    const next = { ...ends, [end]: id }
    setProblem(null)
    setEnds(next)
    setChoosing(next[other] ? null : other)
    if (!next.from || !next.to) return
    if (walkBetween(data, next.from, next.to)) {
      setBuildingId(null)
      setFolded(true)
      frame('route')
    } else {
      setChoosing(end)
      setProblem({ id: (messages += 1), text: 'No path on this map goes there. Choose another place.' })
    }
  }

  const forgetRoute = () => {
    setEnds({ from: null, to: null })
    setChoosing('from')
    setProblem(null)
    setFolded(false)
  }

  /** Clears the route and leaves the panel open for the next one. */
  const clearRoute = () => {
    forgetRoute()
    if (shotId === 'route') frame(hasRoom() ? 'route' : 'campus')
  }

  /** Folds the phone's panel. The map fills the room this makes, so that places can be pressed on it. */
  const foldPanel = (next: boolean) => {
    setFolded(next)
    if (choosing) frame(next ? 'above' : 'route')
  }

  const openPanel = (next: Panel) => {
    if (roaming) frame(shotId)
    if (panel === next) {
      closePanel()
      return
    }
    setPanel(next)
    setListFolded(false)
    setActivityId(null)
    // A route is only there while its panel is.
    if (routing) {
      forgetRoute()
      if (shotId === 'route') frame('campus')
    }
    if (next === 'route') {
      // Looking for a place means sliding along the map, not turning it.
      setDragMode('move')
      if (buildingId && !narrowQuery.matches) {
        // Going somewhere from the building in view is the likeliest walk.
        setEnds({ from: buildingId, to: null })
        setChoosing('to')
      } else {
        // A phone has no room for a close-up beside the panel, so the building is let go and both ends are open to choose.
        setBuildingId(null)
        // This fits the map clear of the panel, so its points can be pressed.
        if (hasRoom()) frame('route')
      }
    }
  }

  const closePanel = () => {
    const button = panel && panelButtons.current[panel]
    // On a phone the buttons are only back once the panel has gone.
    requestAnimationFrame(() => button?.focus({ preventScroll: true }))
    setPanel(null)
    setActivityId(null)
    if (!routing) return
    forgetRoute()
    // A phone also looks from above while places are pressed on the map.
    if (shotId === 'route' || (shotId === 'above' && narrowQuery.matches)) frame('campus')
  }

  /** Takes what is on the canvas as a picture. The buttons and labels over it are not in it. */
  const takeScreenshot = async () => {
    const asked = askForPicture()
    // A still map draws no frame unless asked.
    invalidate()
    const taken = await asked
    if (taken) setPicture(taken)
    else say('Could not take a screenshot.')
  }

  /** Puts the ball on the map and follows it, or goes back to the view from before. */
  const toggleRoaming = () => {
    if (roaming) {
      frame(shotId === 'route' || shotId === 'closeup' ? 'campus' : shotId)
      return
    }
    if (panel) closePanel()
    setBuildingId(null)
    setHoveredId(null)
    setReframed(true)
    setRoaming(true)
    setHelping(true)
  }

  useEffect(() => {
    if (!roaming) return
    const leave = (event: KeyboardEvent) => {
      if (event.key === 'Escape') frame(shotId === 'route' || shotId === 'closeup' ? 'campus' : shotId)
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [frame, roaming, shotId])

  const saveBuilding = (building: Landmark) => {
    const saved = toggleSaved(building.id)
    say(saved ? `${building.name} saved. It comes first when you plan a walk.` : `${building.name} is no longer saved.`)
  }

  // Fresh data can take away what is picked.
  const [laidOut, setLaidOut] = useState(landmarks)
  if (laidOut !== landmarks) {
    setLaidOut(landmarks)
    if ([ends.from, ends.to].some((id) => id && !isShown(id))) clearRoute()
    if (buildingId && !isShown(buildingId)) {
      setBuildingId(null)
      if (shotId === 'closeup') frame('campus')
    }
  }

  /** On the map, a press picks an end of the route while one is being chosen, and a building otherwise. */
  const press = (id: string) => {
    // A tap while rolling would throw the camera off the ball.
    if (roaming) return
    // A building that admins have hidden still stands on the model, but answers to nothing.
    if (!isShown(id)) return
    if (routing && choosing) pickEnd(id)
    else if (!route) toggleBuilding(id)
  }

  // The pointer can leave the window straight from a building.
  useEffect(() => {
    const leave = () => setHoveredId(null)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => document.documentElement.removeEventListener('pointerleave', leave)
  }, [])

  const stageClass = [
    'app__stage',
    dragMode === 'move' && 'app__stage--drag-move',
    hoveredId && 'app__stage--over-building',
    roaming && 'app__stage--roaming',
  ]
    .filter(Boolean)
    .join(' ')

  const activityButton = (
    <ToolButton
      ref={(node) => {
        panelButtons.current.activity = node
      }}
      label="Activity"
      icon={IconCalendarEvent}
      activeIcon={IconX}
      active={panel === 'activity'}
      aria-expanded={panel === 'activity'}
      aria-controls="activity-panel-sheet"
      data-testid="activity-panel-open-button"
      onClick={() => openPanel('activity')}
    />
  )
  const buildingsButton = (
    <ToolButton
      ref={(node) => {
        panelButtons.current.buildings = node
      }}
      label="Buildings"
      icon={IconBuildings}
      activeIcon={IconX}
      active={panel === 'buildings'}
      prominent
      aria-expanded={panel === 'buildings'}
      aria-controls="building-panel-sheet"
      data-testid="building-panel-open-button"
      onClick={() => openPanel('buildings')}
    />
  )

  return (
    <div className={panel ? 'app app--sheet-open' : 'app'}>
      <main className={stageClass} aria-label="3D model of the campus">
        <StageBoundary>
          <Suspense fallback={null}>
            <CampusStage
              camera={camera}
              shotId={flat ? 'flat' : shotId}
              // The camera stays with the picked building while directions open. Only its colour stops standing out.
              buildingId={buildingId}
              highlighted={!routing}
              dragMode={dragMode}
              take={take}
              still={still}
              roaming={roaming}
              rider={rider}
              markers={markers}
              markedIds={markedIds}
              pointIds={pointIds}
              showStops={!choosingOnMap}
              pathsPressable={choosingOnMap}
              route={route}
              theme={theme}
              onPressBuilding={press}
              onHoverBuilding={(id) => setHoveredId(id && isShown(id) ? id : null)}
              onReframe={() => {
                setReframed(true)
                setFolded(true)
              }}
              revealed={ready}
              onReady={() => setReady(true)}
            />
            <div
              className="app__markers"
              {...dragThrough}
              // The map sits beside these in the page, so hand it the wheel for zooming.
              onWheel={(event) => {
                mapUnder()?.dispatchEvent(new WheelEvent('wheel', event.nativeEvent))
              }}
            >
              {pointIds.map((id) => {
                const active = activeIds.includes(id)
                const hovered = hoveredId === id
                return (
                  <div key={id} className={active || hovered ? 'app__marker app__marker--raised' : 'app__marker'}>
                    <PointMarker id={id} active={active} hovered={hovered} onPick={press} onHover={setHoveredId} nodes={markers} />
                  </div>
                )
              })}
              {landmarks.filter((l) => markedIds.includes(l.id)).map((building) => {
                const active = activeIds.includes(building.id)
                const hovered = hoveredId === building.id
                return (
                  <div
                    key={building.id}
                    className={active || hovered ? 'app__marker app__marker--raised' : 'app__marker'}
                  >
                    <BuildingMarker
                      building={building}
                      active={active}
                      hovered={hovered}
                      showCode={showCodes || routing}
                      saved={savedIds.includes(building.id)}
                      nameless={routing}
                      onShowActivity={shownActivity?.landmarkId === building.id ? () => pickActivity(shownActivity) : undefined}
                      onShowDetails={
                        building.id === buildingId && !routing && !roaming && panel !== 'activity' && data.buildings.includes(building)
                          ? () => {
                              setWantedRoom(undefined)
                              setDetailsId(building.id)
                            }
                          : undefined
                      }
                      onPick={press}
                      onHover={setHoveredId}
                      nodes={markers}
                    />
                  </div>
                )
              })}
              {!flat &&
                TOWER_SPOTS.map((tower) => (
                  <div key={tower.id} className="app__marker">
                    <TowerMarker id={tower.id} name={tower.name} distance={tower.distance} nodes={markers} />
                  </div>
                ))}
              {!choosingOnMap && route && junctionsAlong(route).map((stop, i) => (
                <div key={`${route.from}-${route.to}-${stop.id}`} className="app__marker">
                  <StopMarker id={stop.id} order={i} nodes={markers} />
                </div>
              ))}
            </div>

            {ready && (
              <>
                <div className="app__heading">
                  <TitleCard name={CAMPUS_NAME.name} />
                  {SHOWS_FPS && <FpsCounter />}
                </div>

                {/* The camera views are for the model. The flat map has its one. */}
                {!flat && (
                  <div className={['app__views', roaming && 'app__views--roaming', docked && 'app__views--docked'].filter(Boolean).join(' ')}>
                    {roaming ? (
                      <RoamControls rider={rider} onRider={setRider} />
                    ) : (
                      <PillGroup
                        label="Camera view"
                        options={VIEWS}
                        activeId={reframed ? null : shotId}
                        onPick={pickShot}
                        testId="shot-picker"
                      >
                        {docked && (
                          <>
                            {activityButton}
                            {buildingsButton}
                          </>
                        )}
                      </PillGroup>
                    )}
                  </div>
                )}

                <div className="app__sheet app__sheet--buildings">
                  <BuildingPanel
                    selectedId={buildingId}
                    onSelect={pickListed}
                    savedIds={savedIds}
                    onToggleSaved={saveBuilding}
                    open={panel === 'buildings'}
                    onClose={closePanel}
                    folded={listFolded}
                    onFold={setListFolded}
                    showCodes={showCodes}
                    onShowCodesChange={setShowCodes}
                  />
                </div>
                <div className="app__sheet app__sheet--activity">
                  <ActivityPanel selectedId={shownActivity?.id ?? null} onSelect={pickActivity} open={panel === 'activity'} onClose={closePanel} />
                </div>
                <div className="app__sheet">
                  <RoutePanel
                    open={routing}
                    onClose={closePanel}
                    from={ends.from}
                    to={ends.to}
                    choosing={choosing}
                    folded={folded}
                    onFold={foldPanel}
                    onChoose={(end) => {
                      setChoosing(end)
                      setFolded(end === null)
                      setProblem(null)
                    }}
                    onPick={pickEnd}
                    onSwap={() => {
                      setEnds({ from: ends.to, to: ends.from })
                      setProblem(null)
                      if (!route) setChoosing(ends.to ? 'to' : 'from')
                    }}
                    onClear={() => {
                      clearRoute()
                      say('Route cleared.')
                    }}
                    route={route}
                    problem={problem}
                    savedIds={savedIds}
                    mapType={mapType}
                    onMapType={(type) => {
                      setHoveredId(null)
                      setMapType(type)
                    }}
                  />
                </div>

                {helping && <RoamHelp roaming={roaming} rider={rider} onRider={setRider} onClose={() => setHelping(false)} />}
                {picture && <ScreenshotPreview picture={picture} onClose={() => setPicture(null)} />}

                <div className="app__theme">
                  <ToolButton label="Screenshot" icon={IconCamera} data-testid="app-screenshot-button" onClick={takeScreenshot} />
                  <ToolButton
                    label="Help"
                    icon={IconHelp}
                    aria-haspopup="dialog"
                    data-testid="app-help-button"
                    onClick={() => setHelping(true)}
                  />
                  <ToolButton
                    label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                    icon={IconMoon}
                    activeIcon={IconSun}
                    active={theme === 'dark'}
                    data-testid="app-theme-button"
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  />
                </div>

                <div className={docked ? 'app__tools app__tools--middle' : 'app__tools'}>
                  <div className="app__tool">
                    <ToolButton
                      label="Explore"
                      icon={IconBallFootball}
                      activeIcon={IconX}
                      active={roaming}
                      aria-pressed={roaming}
                      data-testid="app-character-button"
                      onClick={toggleRoaming}
                    />
                  </div>
                  <div className="app__tool">
                    <ToolButton
                      ref={(node) => {
                        panelButtons.current.route = node
                      }}
                      label="Navigation"
                      icon={IconRoute}
                      activeIcon={IconX}
                      active={routing}
                      aria-expanded={routing}
                      aria-controls="route-panel-sheet"
                      data-testid="route-panel-open-button"
                      onClick={() => openPanel('route')}
                    />
                  </div>
                  {!roaming && !flat && (
                    <div className="app__tool app__tool--stack">
                      {DRAG_MODES.map((mode) => (
                        <ToolButton
                          key={mode.id}
                          label={mode.label}
                          icon={mode.icon}
                          active={dragMode === mode.id}
                          aria-pressed={dragMode === mode.id}
                          data-testid={`drag-picker-${mode.id}-button`}
                          onClick={() => setDragMode(mode.id)}
                        />
                      ))}
                      <ToolButton
                        label="Codes"
                        icon={IconTag}
                        active={showCodes}
                        aria-pressed={showCodes}
                        data-testid="map-labels-codes-button"
                        onClick={() => setShowCodes((shown) => !shown)}
                      />
                    </div>
                  )}
                  {flat && (
                    <div className="app__tool">
                      <ToolButton label="Zoom in" icon={IconPlus} data-testid="flat-map-zoom-in-button" onClick={() => camera.current?.zoomBy(ZOOM_STEP)} />
                      <ToolButton label="Zoom out" icon={IconMinus} data-testid="flat-map-zoom-out-button" onClick={() => camera.current?.zoomBy(1 / ZOOM_STEP)} />
                    </div>
                  )}
                  {!docked && (
                    <>
                      <div className="app__tool">{activityButton}</div>
                      <div className="app__tool">{buildingsButton}</div>
                    </>
                  )}
                </div>

                {landmarks.filter((l) => l.id === detailsId).map((building) => (
                  <BuildingDetails key={building.id} building={building} room={wantedRoom} onClose={() => setDetailsId(null)} />
                ))}

                <div className="app__toast">
                  <Toast message={toast} onDone={() => setToast(null)} />
                </div>
              </>
            )}
          </Suspense>
          <StageLoading done={ready} />
        </StageBoundary>
      </main>
    </div>
  )
}
