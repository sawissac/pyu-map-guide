import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type Ref,
  type RefObject,
} from 'react'
import { LANDMARKS } from '../data/campus'
import type { MapPoint } from '../data/types'
import { fitted, keptOnMap, onMap, onScreen, slid, zoomedAbout, type Box, type FlatView, type Size } from '../lib/flatView'
import { markerAnchors, placeMarkers } from '../lib/markerLayout'
import type { MarkerNodes } from '../lib/markerNodes'
import { BUILDINGS } from '../lib/plainBuildings'
import { junctionNear, type Route } from '../lib/routes'
import { DRAG_LIMIT, PANEL_ROOM, PHONE_WIDTH, pointInPolygon, toMap } from '../lib/space'
import { subjectFor } from '../lib/subjects'
import { FlatMapGround } from './FlatMapGround'
import './FlatMap.css'

/** What the page can ask of the flat map. */
export type FlatMapHandle = {
  /** Where drags and wheel turns that start on a marker go. */
  surface: () => HTMLElement | null
  zoomBy: (factor: number) => void
}

type FlatMapProps = {
  ref: Ref<FlatMapHandle>
  route: Route | null
  markers: RefObject<MarkerNodes>
  /** Landmarks with a marker on screen. */
  markedIds: string[]
  /** Junctions with a marker on screen. */
  pointIds: string[]
  /** Whether the junctions along the route show their names. */
  showStops: boolean
  /** Whether a press on a path picks the junction nearest to it. */
  pathsPressable: boolean
  /** Landmarks to outline: the one under the pointer, and the ends of the route. */
  outlinedIds: (string | null)[]
  /** Cut to a new view instead of gliding there. */
  still: boolean
  onPress: (id: string) => void
  onHover: (id: string | null) => void
  /** The map is being dragged. */
  onDrag: () => void
}

const FOOTPRINTS = LANDMARKS.flatMap((landmark) =>
  BUILDINGS.filter((b) => landmark.footprints.includes(b.id)).map((b) => ({ key: b.id, id: landmark.id, points: b.points })),
)
/** What the map opens on without a route: every building with a code. */
const CAMPUS = LANDMARKS.filter((l) => l.code).flatMap((l) => FOOTPRINTS.filter((f) => f.id === l.id).flatMap((f) => f.points))

/** A phone has no room for the faculty east of the highway, so it opens on the rest. */
const MAIN_CAMPUS = CAMPUS.filter(([x]) => x < 1900)

/** How long a glide to a new view takes, in milliseconds. */
const GLIDE = 650

/** The part of the screen clear of the title and the panel. */
function roomFor({ width, height }: Size, following: boolean): Box {
  // A phone's panel comes from below, over most of the map while places are listed and less of it beside a route.
  if (width <= PHONE_WIDTH) return { left: 16, top: 90, right: width - 16, bottom: height * (following ? 0.66 : 0.34) }
  return { left: 48, top: 130, right: width - PANEL_ROOM, bottom: height - 90 }
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** The blue line to follow, as thick on screen at any zoom. */
function FlatRoute({ route, zoom }: { route: Route; zoom: number }) {
  const points = route.line.map((p) => p.join(',')).join(' ')
  const ends: [string, MapPoint][] = [
    ['flat-map__end', route.line[0]],
    ['flat-map__end flat-map__end--goal', route.line[route.line.length - 1]],
  ]
  return (
    <g style={{ '--flat-map-pixel': `${1 / zoom}px` } as CSSProperties} data-testid="flat-map-route-content">
      {route.walks.map(([a, b]) => (
        <line key={a.join()} className="flat-map__walk" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
      ))}
      <polyline className="flat-map__route-edge" points={points} pathLength={1} />
      <polyline className="flat-map__route-line" points={points} pathLength={1} />
      {ends.map(([className, [x, y]]) => (
        <circle key={className} className={className} cx={x} cy={y} r={7 / zoom} />
      ))}
    </g>
  )
}

/** The campus drawn flat, north up, as on a street map. Its markers are the same ones the model has. */
export default function FlatMap({
  ref,
  route,
  markers,
  markedIds,
  pointIds,
  showStops,
  pathsPressable,
  outlinedIds,
  still,
  onPress,
  onHover,
  onDrag,
}: FlatMapProps) {
  const surface = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  const [view, setView] = useState<FlatView | null>(null)
  /** The view now, for handlers that run before the page has caught up. */
  const current = useRef<FlatView | null>(null)
  const flight = useRef(0)
  /** The route the view was last fitted to. */
  const fittedTo = useRef<string | null>(null)
  const gesture = useRef({ fingers: new Map<number, { x: number; y: number }>(), from: { x: 0, y: 0 }, moved: false })

  const show = useCallback((next: FlatView) => {
    current.current = next
    setView(next)
  }, [])

  const glide = useCallback(
    (to: FlatView) => {
      cancelAnimationFrame(flight.current)
      const from = current.current
      if (still || !from) return show(to)
      const start = performance.now()
      const step = () => {
        const t = ease(Math.min(1, (performance.now() - start) / GLIDE))
        const mix = (a: number, b: number) => a + (b - a) * t
        show({ x: mix(from.x, to.x), y: mix(from.y, to.y), zoom: mix(from.zoom, to.zoom) })
        if (t < 1) flight.current = requestAnimationFrame(step)
      }
      flight.current = requestAnimationFrame(step)
    },
    [show, still],
  )

  useEffect(() => {
    const node = surface.current
    if (!node) return
    const watch = new ResizeObserver(() => {
      const next = { width: node.clientWidth, height: node.clientHeight }
      setSize(next)
      // A window that changed size may have left the view out of bounds.
      if (current.current) show(keptOnMap(current.current, next))
    })
    watch.observe(node)
    return () => {
      watch.disconnect()
      cancelAnimationFrame(flight.current)
    }
  }, [show])

  // Show the whole of a new route. Turned round it is the same ground, so the view stays.
  useEffect(() => {
    if (!size) return
    const key = route ? [route.from, route.to].sort().join(' ') : null
    const opening = current.current === null
    const fresh = key !== null && key !== fittedTo.current
    fittedTo.current = key
    if (!opening && !fresh) return
    const campus = size.width <= PHONE_WIDTH ? MAIN_CAMPUS : CAMPUS
    const view = fitted(route ? [route.start, ...route.line, route.end] : campus, size, roomFor(size, Boolean(route)))
    if (opening) show(view)
    else glide(view)
  }, [glide, route, show, size])

  useImperativeHandle(
    ref,
    () => ({
      surface: () => surface.current,
      zoomBy: (factor) => {
        if (!size || !current.current) return
        const room = roomFor(size, Boolean(route))
        glide(zoomedAbout(current.current, size, (room.left + room.right) / 2, (room.top + room.bottom) / 2, factor))
      },
    }),
    [glide, route, size],
  )

  // Not through React, whose wheel events cannot stop the browser from zooming the page on a trackpad pinch.
  useEffect(() => {
    const node = surface.current
    if (!node || !size) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      if (!current.current) return
      cancelAnimationFrame(flight.current)
      const box = node.getBoundingClientRect()
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015))
      show(zoomedAbout(current.current, size, event.clientX - box.left, event.clientY - box.top, factor))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [show, size])

  // It can go while the pointer is still on it, and then no event says so.
  useEffect(() => () => onHover(null), [onHover])

  const anchors = useMemo(
    () =>
      markerAnchors(
        { markedIds, pointIds, route, showStops },
        (id) => {
          const roof = subjectFor(id)?.roof
          return roof && toMap(roof.x, roof.z)
        },
        (at) => at,
      ),
    [markedIds, pointIds, route, showStops],
  )

  // After every change, since a marker drawn again loses what placing gave it.
  useEffect(() => {
    if (!size || !view) return
    const place = () =>
      placeMarkers(markers.current, anchors, size.width, ({ at }) => {
        const [x, y] = onScreen(view, size, at)
        return { x, y, seen: x > -40 && x < size.width + 40 && y > -40 && y < size.height + 40 }
      })
    place()
    // A label that is still opening has not its full width yet.
    const later = setTimeout(place, 400)
    return () => clearTimeout(later)
  })

  /** What a press at this spot would pick. */
  const placeAt = (event: ReactPointerEvent) => {
    if (!size || !current.current || !surface.current) return null
    const box = surface.current.getBoundingClientRect()
    const at = onMap(current.current, size, event.clientX - box.left, event.clientY - box.top)
    const building = FOOTPRINTS.find((f) => pointInPolygon(...at, f.points))
    return building?.id ?? (pathsPressable ? junctionNear(at) : null)
  }

  const press = (event: ReactPointerEvent) => {
    const held = gesture.current
    cancelAnimationFrame(flight.current)
    event.currentTarget.setPointerCapture(event.pointerId)
    const at = { x: event.clientX, y: event.clientY }
    held.fingers.set(event.pointerId, at)
    // A second finger makes it a pinch, which is no press.
    held.moved = held.fingers.size > 1
    if (!held.moved) held.from = { ...at }
  }

  const move = (event: ReactPointerEvent) => {
    const { fingers, from } = gesture.current
    const finger = fingers.get(event.pointerId)
    if (!finger) {
      if (event.pointerType === 'mouse') onHover(placeAt(event))
      return
    }
    if (!size || !current.current) return
    const now = { x: event.clientX, y: event.clientY }
    if (!gesture.current.moved) {
      if (Math.hypot(now.x - from.x, now.y - from.y) <= DRAG_LIMIT) return
      gesture.current.moved = true
      onDrag()
    }
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1]
    if (other) {
      const box = event.currentTarget.getBoundingClientRect()
      const middle = (p: { x: number; y: number }) => ({ x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 })
      const [before, after] = [middle(finger), middle(now)]
      const spread = (p: { x: number; y: number }) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y))
      const zoomed = zoomedAbout(current.current, size, before.x - box.left, before.y - box.top, spread(now) / spread(finger))
      show(slid(zoomed, size, after.x - before.x, after.y - before.y))
    } else {
      show(slid(current.current, size, now.x - finger.x, now.y - finger.y))
    }
    fingers.set(event.pointerId, now)
  }

  const lift = (event: ReactPointerEvent) => {
    const { fingers, moved } = gesture.current
    if (!fingers.delete(event.pointerId) || fingers.size > 0 || moved || event.button !== 0) return
    const id = placeAt(event)
    if (id) onPress(id)
  }

  return (
    <div
      ref={surface}
      className="flat-map"
      data-testid="flat-map-content"
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={(event) => gesture.current.fingers.delete(event.pointerId)}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') onHover(null)
      }}
    >
      <svg className="flat-map__drawing" aria-hidden="true">
        {view && size && (
          <g transform={`translate(${size.width / 2 - view.x * view.zoom} ${size.height / 2 - view.y * view.zoom}) scale(${view.zoom})`}>
            <FlatMapGround />
            {FOOTPRINTS.filter((f) => outlinedIds.includes(f.id)).map((f) => (
              <polygon key={f.key} className="flat-map__outline" points={f.points.map((p) => p.join(',')).join(' ')} />
            ))}
            {route && <FlatRoute key={`${route.from} ${route.to}`} route={route} zoom={view.zoom} />}
          </g>
        )}
      </svg>
    </div>
  )
}
