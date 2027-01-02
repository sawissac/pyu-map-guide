import { IconBuildings, IconCalendarEvent, IconDoorExit, IconMap2, IconMinus, IconPlus, IconRoute, IconSpeakerphone } from '@tabler/icons-react'
import { useQueryStates } from 'nuqs'
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Rider } from './lib/character'
import './App.css'
import { ActivityPanel } from './components/ActivityPanel'
import { AnnouncementBanner } from './components/AnnouncementBanner'
import { AnnouncementPanel } from './components/AnnouncementPanel'
import { BuildingDetails } from './components/BuildingDetails'
import { TowerMarker } from './components/TowerMarker'
import { TitleCard } from './components/TitleCard'
import { BuildingMarker } from './components/BuildingMarker'
import { BuildingPanel } from './components/BuildingPanel'
import { FpsCounter } from './components/FpsCounter'
import { IdleScreen } from './components/IdleScreen'
import { MainMenu, type MainMenuItem } from './components/MainMenu'
import { Credits } from './components/Credits'
import { MoreMenu } from './components/MoreMenu'
import { MusicPlayer } from './components/MusicPlayer'
import { PointMarker } from './components/PointMarker'
import { RoamControls } from './components/RoamControls'
import { RoamHelp } from './components/RoamHelp'
import { PhotoMode } from './components/PhotoMode'
import { PHOTO_DEFAULTS, type PhotoHandle, type PhotoNodes } from './lib/photo'
import { isTower, TOWER_SPOTS } from './lib/towers'
import { MapName } from './components/MapName'
import { MapSwitch, type MapType } from './components/MapSwitch'
import { RoutePanel, type RouteEnd } from './components/RoutePanel'
import { StageBoundary } from './components/StageFallback'
import { StageLoading, type LoadingStep } from './components/StageLoading'
import { StopMarker } from './components/StopMarker'
import { WeatherCard } from './components/WeatherCard'
import { Tuck } from './components/Tuck'
import { Toast, type ToastMessage } from './components/Toast'
import { ToolButton } from './components/ToolButton'
import type { Activity } from './data/activities'
import { CAMPUS_NAME, type Landmark } from './data/campus'
import { useCampusData, useCampusSettled, walkBetween, walkFor } from './lib/campusData'
import type { MarkerNodes } from './lib/markerNodes'
import { JUNCTIONS, junctionsAlong } from './lib/routes'
import { markRead, useReadAnnouncements } from './lib/readAnnouncements'
import { toggleSaved, useSavedPlaces } from './lib/savedPlaces'
import { mapUnder, useDragThrough } from './lib/dragThrough'
import type { DragMode, ShotId } from './lib/shots'
import type { CameraHandle } from './scene/view'
import { setTheme, useTheme } from './lib/theme'
import { opened, VIEW, type ViewLink } from './lib/viewLink'
import { useSeason, useWeather } from './lib/weather'

const loadStage = () => import('./scene/CampusStage')
const CampusStage = lazy(loadStage)

/** How much one press of a zoom button brings the flat map nearer. */
const ZOOM_STEP = 1.5

/** Below this the sidebar comes up over the model, so it folds once a building is picked. */
const narrowQuery = window.matchMedia('(max-width: 720px)')

/** The frame counter and the view of the polygons are for checking the map while developing. The built site leaves them out. */
const DEVELOPING = import.meta.env.DEV

/** Wide enough for the whole map beside an open panel. */
const roomyQuery = window.matchMedia('(min-width: 1080px) and (orientation: landscape)')

/** Whether the map can be shown clear of the open route panel: beside it, or on a phone above it. */
const hasRoom = () => roomyQuery.matches || narrowQuery.matches
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribeToMotion(onChange: () => void) {
  motionQuery.addEventListener('change', onChange)
  return () => motionQuery.removeEventListener('change', onChange)
}

/** Phones and tablets, a large one on its side included. On a computer the map has room beside the top menu. */
const handheldQuery = window.matchMedia('(max-width: 1024px), (pointer: coarse)')

function subscribeToHandheld(onChange: () => void) {
  handheldQuery.addEventListener('change', onChange)
  return () => handheldQuery.removeEventListener('change', onChange)
}

type Panel = 'buildings' | 'route' | 'activity' | 'announcements'

let messages = 0

export default function App() {
  const [ready, setReady] = useState(false)
  const [loadingStep, setLoadingStep] = useState<LoadingStep>(0)
  const [shotId, setShotId] = useState<ShotId>('campus')
  /** What the camera was last sent to: a building, or a tower. */
  const [buildingId, setBuildingId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [dragMode, setDragMode] = useState<DragMode>('move')
  /** Whether someone is out exploring. */
  const [roaming, setRoaming] = useState(false)
  const [rider, setRider] = useState<Rider>('boy')
  /** Whether the instructions are open. They open by themselves each time someone sets out. */
  const [helping, setHelping] = useState(false)
  const weather = useWeather()
  const [crediting, setCrediting] = useState(false)
  /** Whether the map is seen through the camera of photo mode, which takes the place of every other control. */
  const [photographing, setPhotographing] = useState(false)
  /** Kept when photo mode is left, for the next time. */
  const [photoSettings, setPhotoSettings] = useState(PHOTO_DEFAULTS)
  /** Whether the focus stays on a spot that was tapped. */
  const [focusLocked, setFocusLocked] = useState(false)
  const photographer = useRef<PhotoHandle>(null)
  const photoFrame = useRef<HTMLDivElement>(null)
  const photoFocus = useRef<HTMLDivElement>(null)
  const photoNodes: PhotoNodes = { frame: photoFrame, focus: photoFocus }
  /** Bumped on every request, so asking for the current shot again re-frames it. */
  const [take, setTake] = useState(0)
  const [showCodes, setShowCodes] = useState(opened.codes ?? true)
  /** Whether the map shows the polygons it is built of, be it the model or the flat one. */
  const [polygons, setPolygons] = useState(false)
  /** On a phone, the building sidebar folds down to the picked building. */
  const [listFolded, setListFolded] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  /** While More is open, the sidebar is out of sight. It comes back as it was left, with its route or its building. */
  const [moreOpen, setMoreOpen] = useState(false)
  const [musicOpen, setMusicOpen] = useState(false)
  /** On a phone or tablet, whether the top menu shows while the map is still. It makes way for a moving map either way. */
  const [topMenu, setTopMenu] = useState(true)
  const [ends, setEnds] = useState<Record<RouteEnd, string | null>>({ from: null, to: null })
  const [choosing, setChoosing] = useState<RouteEnd | null>('from')
  /** Whether the directions show the questions that admins answered, in place of a walk of one's own. */
  const [questioning, setQuestioning] = useState(false)
  /** The question whose place or route is on the map. */
  const [questionId, setQuestionId] = useState<string | null>(null)
  /** Whether the campus shows as a model or as a flat map, and that on its desk or by itself. It stays as picked while the page is open. */
  const [mapType, setMapType] = useState<MapType>(opened.map ?? '3d')
  const [, setAddress] = useQueryStates(VIEW)
  /** What the address asked for when the page was opened, until the map shows it. */
  const [wanted, setWanted] = useState<ViewLink | null>(opened)
  const camera = useRef<CameraHandle>(null)
  /** The building whose details were last asked for. */
  const [detailsId, setDetailsId] = useState<string | null>(null)
  /** Whether the building sidebar has gone from its list into the details of the picked building. */
  const [inDetails, setInDetails] = useState(false)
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
  // The loading screen says what is being waited for. If the code fails to load, StageBoundary tells.
  useEffect(() => {
    loadStage().then(
      () => setLoadingStep((step) => (step === 0 ? 1 : step)),
      () => {},
    )
  }, [])

  const still = useSyncExternalStore(subscribeToMotion, () => motionQuery.matches)
  const handheld = useSyncExternalStore(subscribeToHandheld, () => handheldQuery.matches)
  const dragThrough = useDragThrough()
  const theme = useTheme()
  const savedIds = useSavedPlaces()

  const data = useCampusData()
  const settled = useCampusSettled()
  const season = useSeason()
  const { landmarks, activities, announcements, questions } = data
  const readIds = useReadAnnouncements()
  const unread = announcements.filter((a) => !readIds.includes(a.id))
  const isShown = (id: string) => landmarks.some((l) => l.id === id) || JUNCTIONS.some((j) => j.id === id) || isTower(id)

  const routing = panel === 'route'
  /** Fresh data can take the questions away, and then there is nothing but the directions. */
  const asking = routing && questioning && questions.length > 0
  const question = (asking && questions.find((q) => q.id === questionId)) || null
  /** The place that answers it, if that is not a route. */
  const answerId = question && !question.to ? question.from : null
  const route = useMemo(() => {
    if (asking) return question && walkFor(data, question)
    return ends.from && ends.to ? walkBetween(data, ends.from, ends.to) : null
  }, [asking, data, ends, question])
  /** The flat map is a drawn map laid on the board and seen from straight above. Exploring is for the model. */
  const flat = mapType !== '3d' && !roaming
  /** The flat map by itself, without the desk and the room around it. That makes it light to draw. */
  const lite = mapType === 'lite' && !roaming
  /** Directions on the flat map have a view of their own. */
  const viewable = !(flat && routing)
  const detailing = inDetails && panel === 'buildings' && detailsId !== null && detailsId === buildingId
  /** Shows over its building, while the list is open and the camera is still on it. */
  const shownActivity = activities.find((a) => panel === 'activity' && a.id === activityId && a.landmarkId === buildingId)
  /** While an activity shows, its building has the only marker on the map. */
  const onlyId = shownActivity ? buildingId : null
  /** Beside directions, buildings show no more than their codes. Any building can still be pressed on the model. */
  const markedIds = useMemo(() => (onlyId ? [onlyId] : landmarks.filter((l) => !routing || l.codes?.length || l.id === answerId).map((l) => l.id)), [answerId, landmarks, onlyId, routing])
  /** Every point is on the map while an end is being chosen. After that, only the chosen ones are. */
  const choosingOnMap = routing && !asking && choosing !== null
  const pointIds = useMemo(
    () => JUNCTIONS.map((j) => j.id).filter((id) => choosingOnMap || id === answerId || id === buildingId || (route && (id === route.from || id === route.to))),
    [answerId, buildingId, choosingOnMap, route],
  )
  const activeIds = asking ? [answerId ?? route?.from, route?.to] : route || routing ? [ends.from, ends.to] : [buildingId]

  const frame = useCallback((id: ShotId) => {
    // Any view of the map takes the camera back from the character.
    setRoaming(false)
    setShotId(id)
    setTake((n) => n + 1)
  }, [])

  /** Changes between the maps, keeping to the building or the walk in view. */
  const pickMap = (type: MapType) => {
    if (type === mapType) return
    setHoveredId(null)
    setMapType(type)
    // Both flat maps are seen from the same spot, so the camera stays where it is.
    if (type === '3d' || mapType === '3d') frame(shotId)
  }

  const say = (text: string) => setToast({ id: (messages += 1), text })

  /** Call before moving to a close-up. Going from one close-up to the next keeps the view they all started from. */
  const rememberView = useCallback(() => {
    if (shotId !== 'closeup') origin.current = { shotId: shotId === 'above' ? 'above' : 'campus', listed: panel === 'buildings' }
  }, [panel, shotId])

  /** Starts over with the whole campus in view and nothing picked. */
  const showCampus = () => {
    setBuildingId(null)
    setInDetails(false)
    setPanel((current) => (current === 'buildings' ? null : current))
    frame('campus')
  }

  /** Shows the details of the picked building in the sidebar, in place of the list. */
  const openDetails = (id: string, room?: string) => {
    setWantedRoom(room)
    setDetailsId(id)
    setInDetails(true)
    setPanel('buildings')
  }

  /** Picks a building, from the sidebar or the model, and shows it in the sidebar. Picking the same one again goes back to how it was. */
  const toggleBuilding = (id: string) => {
    if (id === buildingId) {
      setBuildingId(null)
      setInDetails(false)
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
      // With details open, those of the next building take their place. Shops and stops have none.
      if (detailing && data.buildings.some((b) => b.id === id)) openDetails(id)
      else setInDetails(false)
      frame('closeup')
    }
  }

  /** Flies to a tower, with nothing beside it as there is no more to tell. Picking the same one again goes back to how it was. */
  const toggleTower = (id: string) => {
    if (id === buildingId) {
      setBuildingId(null)
      frame(shotId === 'closeup' ? origin.current.shotId : shotId)
      return
    }
    rememberView()
    setBuildingId(id)
    setPanel(null)
    setInDetails(false)
    setActivityId(null)
    frame('closeup')
  }

  /** Picks a building in the list. Where a room was searched for, its details open on the floor of that room. */
  const pickListed = (id: string, room?: string) => (room ? showListed(id, room) : toggleBuilding(id))

  /** Opens the details of a building in the list, and flies there if it was not picked yet. */
  const showListed = (id: string, room?: string) => {
    if (id !== buildingId) toggleBuilding(id)
    openDetails(id, room)
  }

  /** Flies to where an activity is, with the list of activities beside it. */
  const pickActivity = (activity: Activity) => {
    // As with a building, a tap while exploring would throw the camera off the character.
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

  /** Goes back to the whole map from the answer of a question. */
  const leaveAnswer = () => {
    setQuestionId(null)
    setBuildingId(null)
    if (shotId === 'route' || shotId === 'closeup') frame(hasRoom() ? 'route' : 'campus')
  }

  /** Changes between the directions and the questions. Each starts over, as they share the map. */
  const ask = (next: boolean) => {
    if (next === asking) return
    setBuildingId(null)
    setFolded(false)
    setQuestionId(null)
    setQuestioning(next)
    forgetRoute()
    frame(hasRoom() ? 'route' : 'campus')
  }

  /** Plans a walk to the place that answers a question. Only its start is left to choose. */
  const walkToAnswer = (id: string) => {
    setBuildingId(null)
    setQuestionId(null)
    setQuestioning(false)
    forgetRoute()
    setEnds({ from: null, to: id })
    frame(hasRoom() ? 'route' : 'campus')
  }

  /** Shows the place or the route of a question on the map, or all questions again. */
  const pickQuestion = (id: string | null) => {
    const picked = questions.find((q) => q.id === id)
    if (!picked) {
      setFolded(false)
      leaveAnswer()
      return
    }
    setQuestionId(picked.id)
    setFolded(true)
    // A place is shown as a picked building is.
    setBuildingId(picked.to ? null : picked.from)
    frame(picked.to ? 'route' : 'closeup')
  }

  /** Folds the phone's panel. The map fills the room this makes, so that places can be pressed on it. */
  const foldPanel = (next: boolean) => {
    setFolded(next)
    if (asking ? !question : choosing) frame(next ? 'above' : 'route')
  }

  const openPanel = (next: Panel) => {
    if (roaming) frame(shotId)
    if (panel === next) {
      closePanel()
      return
    }
    setPanel(next)
    setInDetails(false)
    setListFolded(false)
    setActivityId(null)
    // A route is only there while its panel is.
    if (routing) {
      forgetRoute()
      if (answerId) setBuildingId(null)
      if (shotId === 'route' || answerId) frame('campus')
    }
    setQuestioning(false)
    setQuestionId(null)
    if (next === 'route') {
      // Looking for a place means sliding along the map, not turning it.
      setDragMode('move')
      if (buildingId && !isTower(buildingId) && !narrowQuery.matches) {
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
    setInDetails(false)
    setActivityId(null)
    if (!routing) return
    forgetRoute()
    setQuestionId(null)
    if (answerId) setBuildingId(null)
    // A phone also looks from above while places are pressed on the map.
    if (shotId === 'route' || answerId || (shotId === 'above' && narrowQuery.matches)) frame('campus')
  }

  /** Opens photo mode on the view as it is now. */
  const startPhoto = () => {
    setHoveredId(null)
    setFocusLocked(false)
    setPhotoSettings((last) => ({ ...last, zoom: 1, roll: 0 }))
    setPhotographing(true)
  }

  /** Puts the boy or the girl on the map and follows them, or goes back to the view from before. */
  const toggleRoaming = () => {
    if (roaming) {
      frame(shotId === 'route' || shotId === 'closeup' ? 'campus' : shotId)
      return
    }
    if (panel) closePanel()
    setBuildingId(null)
    setHoveredId(null)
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
    if (questionId && !questions.some((q) => q.id === questionId)) leaveAnswer()
    if (buildingId && !isShown(buildingId)) {
      setBuildingId(null)
      if (shotId === 'closeup') frame('campus')
    }
  }

  /** Shows what the address asks for. Does nothing yet while that may still come with the data. */
  const follow = useEffectEvent((link: ViewLink) => {
    const known = (id: string | null) => id !== null && isShown(id)
    const asksFor = link.question ? [questions.some((q) => q.id === link.question)] : link.panel === 'directions' ? [link.from, link.to].filter((id) => id !== null).map(known) : link.place ? [known(link.place)] : []
    if (asksFor.includes(false)) {
      if (!settled) return
      say('What this link leads to is no longer on the map.')
      setWanted(null)
      return
    }
    setWanted(null)
    if (link.question) {
      setPanel('route')
      setQuestioning(true)
      pickQuestion(link.question)
    } else if (link.panel === 'directions' || link.panel === 'questions') {
      const walk = link.from && link.to && link.from !== link.to ? walkBetween(data, link.from, link.to) : null
      setPanel('route')
      setQuestioning(link.panel === 'questions')
      setEnds(walk || !link.from || !link.to ? { from: link.from, to: link.to } : { from: null, to: link.to })
      setChoosing(walk ? null : link.from && !link.to ? 'to' : 'from')
      setFolded(walk !== null)
      frame(walk || hasRoom() ? 'route' : 'campus')
    } else if (link.place) {
      const id = link.place
      const building = data.buildings.some((b) => b.id === id)
      const activity = link.panel === 'activity' && activities.find((a) => a.landmarkId === id)
      if (activity) return pickActivity(activity)
      setBuildingId(id)
      setListFolded(true)
      // There is no more to tell about a tower or a point of the paths.
      if (landmarks.some((l) => l.id === id)) setPanel('buildings')
      if (building && (link.panel === 'details' || link.room)) openDetails(id, link.room ?? undefined)
      frame('closeup')
    } else if (link.panel === 'news') setPanel('announcements')
    else if (link.panel === 'buildings' || link.panel === 'activity') setPanel(link.panel)
  })
  useEffect(() => {
    if (!ready || !wanted) return
    const timer = setTimeout(() => follow(wanted))
    return () => clearTimeout(timer)
  }, [data, ready, settled, wanted])

  /** The view as the address tells it. What is as always is left out. */
  const address: ViewLink = {
    map: mapType === '3d' ? null : mapType,
    panel: routing ? (asking ? (question ? null : 'questions') : 'directions') : detailing ? 'details' : panel === 'announcements' ? 'news' : panel === 'activity' ? 'activity' : panel === 'buildings' && !buildingId ? 'buildings' : null,
    place: routing ? null : buildingId,
    room: detailing ? (wantedRoom ?? null) : null,
    from: routing && !asking ? ends.from : null,
    to: routing && !asking ? ends.to : null,
    question: question?.id ?? null,
    // These are only there while they are as the link asked.
    theme: theme === opened.theme ? theme : null,
    season: season === opened.season ? season : null,
    codes: showCodes ? null : false,
  }
  const written = JSON.stringify(address)
  useEffect(() => {
    if (!wanted) void setAddress(JSON.parse(written) as ViewLink)
  }, [setAddress, wanted, written])

  /** On the map, a press picks an end of the route while one is being chosen, and a building otherwise. */
  const press = (id: string) => {
    // A tap while exploring would throw the camera off the character. In photo mode it sets the focus.
    if (roaming || photographing) return
    // A building that admins have hidden still stands on the model, but answers to nothing.
    if (!isShown(id)) return
    if (isTower(id)) {
      toggleTower(id)
    } else if (choosingOnMap) pickEnd(id)
    // The questions are left alone by a press beside them, as its panel would take their place.
    else if (!route && !asking) toggleBuilding(id)
  }

  // The pointer can leave the window straight from a building.
  useEffect(() => {
    const leave = () => setHoveredId(null)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => document.documentElement.removeEventListener('pointerleave', leave)
  }, [])

  const stageClass = [
    'app__stage',
    (flat || dragMode === 'move') && 'app__stage--drag-move',
    hoveredId && 'app__stage--over-building',
    roaming && 'app__stage--roaming',
    photographing && 'app__stage--aiming',
  ]
    .filter(Boolean)
    .join(' ')

  const opener = (id: Panel, label: string, icon: MainMenuItem['icon'], sheet: string, fresh?: number): MainMenuItem => ({
    id,
    label,
    icon,
    fresh,
    open: panel === id && !moreOpen,
    controls: `${sheet}-sheet`,
    testId: `${sheet}-open-button`,
    ref: (node) => {
      panelButtons.current[id] = node
    },
    onPick: () => {
      // Out of sight behind More, it only has to come back.
      if (panel !== id || !moreOpen) openPanel(id)
    },
  })
  /** Out exploring, the only way is back. */
  const menuItems: MainMenuItem[] = roaming
    ? [{ id: 'leave', label: 'Leave', icon: IconDoorExit, testId: 'app-character-button', onPick: toggleRoaming }]
    : [
        opener('buildings', 'Buildings', IconBuildings, 'building-panel'),
        opener('route', 'Directions', IconRoute, 'route-panel'),
        opener('activity', 'Activity', IconCalendarEvent, 'activity-panel'),
        // Without any it would only take room.
        ...(announcements.length > 0 || panel === 'announcements' ? [opener('announcements', 'News', IconSpeakerphone, 'announcement-panel', unread.length)] : []),
      ]

  return (
    <div className={['app', panel && 'app--sheet-open', moreOpen && 'app--more-open', photographing && 'app--photographing'].filter(Boolean).join(' ')}>
      <main className={stageClass} aria-label="3D model of the campus">
        <StageBoundary>
          <Suspense fallback={null}>
            <CampusStage
              camera={camera}
              photographer={photographer}
              photo={photographing ? { settings: photoSettings, locked: focusLocked, onLock: () => setFocusLocked(true), nodes: photoNodes } : null}
              shotId={flat ? 'flat' : shotId}
              // The camera stays with the picked building while directions open. Only its colour stops standing out.
              buildingId={buildingId}
              highlighted={!routing || answerId !== null}
              flatOn={shotId === 'closeup' && (!routing || answerId) && !isTower(buildingId) ? buildingId : null}
              // A camera is turned to aim it. Two fingers or the other button slide it along.
              dragMode={photographing ? 'rotate' : dragMode}
              take={take}
              still={still}
              lite={lite}
              roaming={roaming}
              rider={rider}
              onNobody={() => {
                setHelping(false)
                toggleRoaming()
                say('The boy and the girl could not be loaded. Please try again.')
              }}
              markers={markers}
              markedIds={markedIds}
              pointIds={pointIds}
              showStops={!choosingOnMap}
              pathsPressable={choosingOnMap}
              towersPressable={!flat && !routing}
              route={route}
              theme={theme}
              polygons={polygons}
              onPressBuilding={press}
              onHoverBuilding={(id) => setHoveredId(id && !photographing && isShown(id) ? id : null)}
              onReframe={() => setFolded(true)}
              revealed={ready}
              onDrawn={() => setLoadingStep(2)}
              onReady={() => setReady(true)}
            />
            <div
              className="app__markers"
              data-marker-layer
              {...dragThrough}
              // The map sits beside these in the page, so hand it a mouse's wheel for zooming. The camera listens here
              // for a trackpad itself.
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
              {/* Before the buildings, whose tags lie on top where the two meet. */}
              {TOWER_SPOTS.map(({ id, placeId, name, distance }) => {
                // The flat map has no masts, so their tags fade away there.
                const active = !flat && activeIds.includes(placeId)
                const hovered = !flat && hoveredId === placeId
                return (
                  <div key={id} className={active || hovered ? 'app__marker app__marker--raised' : 'app__marker'}>
                    <TowerMarker
                      id={id}
                      placeId={placeId}
                      name={name}
                      distance={distance}
                      shown={showCodes && !flat}
                      // The masts really stand off the map, so no walk leads there.
                      pressable={!routing}
                      active={active}
                      hovered={hovered}
                      onPick={press}
                      onHover={setHoveredId}
                      nodes={markers}
                    />
                  </div>
                )
              })}
              {landmarks.filter((l) => l.codes?.length).map(({ id, name }) => (
                <div key={id} className="app__marker">
                  <MapName id={id} name={name} nodes={markers} />
                </div>
              ))}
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
                        building.id === buildingId && !routing && !roaming && !detailing && panel !== 'activity' && data.buildings.includes(building)
                          ? () => openDetails(building.id)
                          : undefined
                      }
                      onPick={press}
                      onHover={setHoveredId}
                      nodes={markers}
                    />
                  </div>
                )
              })}
              {!choosingOnMap && route && junctionsAlong(route).map((stop, i) => (
                <div key={`${route.from}-${route.to}-${stop.id}`} className="app__marker">
                  <StopMarker id={stop.id} order={i} nodes={markers} />
                </div>
              ))}
            </div>

            {ready && (
              <>
                <Tuck className={musicOpen ? 'app__heading app__heading--raised' : 'app__heading'} tuckedClass="app__heading--tucked" stays={!handheld || musicOpen} away={handheld && !topMenu}>
                  <div className="app__title">
                    <TitleCard name={CAMPUS_NAME.name} />
                  </div>
                  <div className={weather ? 'app__music' : 'app__music app__music--alone'}>
                    <MusicPlayer open={musicOpen} onOpen={setMusicOpen} />
                  </div>
                  {weather && (
                    <div className="app__weather">
                      <WeatherCard />
                    </div>
                  )}
                  {DEVELOPING && (
                    <div className="app__readings">
                      <FpsCounter polygons={polygons ? (flat ? '2d' : '3d') : null} />
                    </div>
                  )}
                </Tuck>

                {/* Out exploring, this holds the joystick. */}
                <Tuck className={roaming ? 'app__views app__views--roaming' : 'app__views'} tuckedClass="app__views--tucked" stays={!handheld || roaming} away={handheld && !topMenu && !roaming}>
                  {roaming ? (
                    <RoamControls rider={rider} onRider={setRider} />
                  ) : (
                    <>
                      <MapSwitch mapType={mapType} onMapType={pickMap} />
                      {viewable && (
                        <button type="button" className="app__campus" aria-label="Whole campus" data-testid="shot-picker-campus-button" onClick={showCampus}>
                          <IconMap2 className="app__campus-icon" stroke={1.75} aria-hidden="true" />
                          <span className="app__campus-label">Whole campus</span>
                        </button>
                      )}
                    </>
                  )}
                </Tuck>

                <div className="app__sheet app__sheet--buildings" inert={moreOpen}>
                  <BuildingPanel
                    selectedId={buildingId}
                    onSelect={pickListed}
                    onShowDetails={showListed}
                    savedIds={savedIds}
                    onToggleSaved={saveBuilding}
                    open={panel === 'buildings' && !detailing}
                    behind={detailing}
                    onClose={closePanel}
                    folded={listFolded}
                    onFold={setListFolded}
                  />
                  <BuildingDetails
                    building={landmarks.find((l) => l.id === detailsId)}
                    room={wantedRoom}
                    open={detailing}
                    onBack={() => setInDetails(false)}
                    onClose={closePanel}
                  />
                </div>
                <div className="app__sheet app__sheet--activity" inert={moreOpen}>
                  <ActivityPanel selectedId={shownActivity?.id ?? null} onSelect={pickActivity} open={panel === 'activity'} onClose={closePanel} />
                </div>
                <div className="app__sheet app__sheet--announcements" inert={moreOpen}>
                  <AnnouncementPanel open={panel === 'announcements'} onClose={closePanel} />
                </div>
                {/* Only over a map that nothing else is open on. */}
                {unread.length > 0 && !panel && !moreOpen && !musicOpen && !roaming && !photographing && (
                  <div className="app__news">
                    <AnnouncementBanner unread={unread} onOpen={() => openPanel('announcements')} onDismiss={() => markRead(unread.map((a) => a.id))} />
                  </div>
                )}
                <div className="app__sheet" inert={moreOpen}>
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
                    questions={questions}
                    asking={asking}
                    onAsking={ask}
                    question={question}
                    onQuestion={pickQuestion}
                    onWalkTo={walkToAnswer}
                  />
                </div>

                {helping && <RoamHelp roaming={roaming} flat={flat} rider={rider} onRider={setRider} onClose={() => setHelping(false)} />}
                {crediting && <Credits onClose={() => setCrediting(false)} />}
                {photographing && (
                  <PhotoMode
                    settings={photoSettings}
                    onSettings={setPhotoSettings}
                    locked={focusLocked}
                    onUnlock={() => setFocusLocked(false)}
                    nodes={photoNodes}
                    onTake={(size) => photographer.current?.take(size) ?? Promise.resolve(null)}
                    onProblem={say}
                    dark={theme === 'dark'}
                    onDark={(dark) => setTheme(dark ? 'dark' : 'light')}
                    onClose={() => setPhotographing(false)}
                  />
                )}

                <div className={roaming ? 'app__tools app__tools--roaming' : 'app__tools'}>
                  {flat && (
                    <div className="app__zoom">
                      <ToolButton label="Zoom in" icon={IconPlus} data-testid="flat-map-zoom-in-button" onClick={() => camera.current?.zoomBy(ZOOM_STEP)} />
                      <ToolButton label="Zoom out" icon={IconMinus} data-testid="flat-map-zoom-out-button" onClick={() => camera.current?.zoomBy(1 / ZOOM_STEP)} />
                    </div>
                  )}
                  <MainMenu
                    items={menuItems}
                    upright={roaming}
                    open={moreOpen}
                    onOpen={setMoreOpen}
                    more={(close) => (
                      <MoreMenu
                        roaming={roaming}
                        flat={flat}
                        onExplore={toggleRoaming}
                        onAbove={() => frame('above')}
                        onPhoto={startPhoto}
                        onHelp={() => setHelping(true)}
                        onCredits={() => setCrediting(true)}
                        showCodes={showCodes}
                        onShowCodes={setShowCodes}
                        topMenu={handheld ? topMenu : null}
                        onTopMenu={setTopMenu}
                        dark={theme === 'dark'}
                        onDark={(dark) => setTheme(dark ? 'dark' : 'light')}
                        polygons={DEVELOPING ? polygons : null}
                        onPolygons={setPolygons}
                        dragMode={dragMode}
                        onDragMode={setDragMode}
                        onClose={close}
                      />
                    )}
                  />
                </div>

                <div className="app__toast">
                  <Toast message={toast} onDone={() => setToast(null)} />
                </div>
                <IdleScreen />
              </>
            )}
          </Suspense>
          <StageLoading step={loadingStep} done={ready} />
        </StageBoundary>
      </main>
    </div>
  )
}
