import { IconFocusCentered, IconMinus, IconPlus, type TablerIcon } from '@tabler/icons-react'
import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type Ref } from 'react'
import { CAR_PARKS, COURTS, LANDMARKS, PONDS, TRACK } from '../../data/campus'
import { SignIcon } from '../../components/SignIcon'
import { ROADS, WATERWAYS } from '../../data/roads'
import type { MapPoint, Road } from '../../data/types'
import { alongLine } from '../../lib/roadStretch'
import type { AddedPlot } from '../../lib/addedPlots'
import { lettersFor } from '../../lib/landmarkIcons'
import { BUILDINGS } from '../../lib/plainBuildings'
import { DRAG_LIMIT, MAP_H, MAP_W, MAP_X, MAP_Y, mapOutline, smoothLoop } from '../../lib/space'
import { pixelsDown, watchTrackpad } from '../../lib/trackpad'
import type { Building, Place } from '../lib/campus'
import './CampusMap.css'
import { CodeStack } from './CodeStack'

const NEAREST = 5
const FARTHEST = 0.12
/** Around the buildings of the campus itself, which the map opens on. */
const HOME: [west: number, north: number, east: number, south: number] = [240, -180, 1900, 1440]

const path = (points: MapPoint[]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const STREETS = ROADS.filter((r) => r.kind !== 'path').sort((a, b) => Number(a.kind === 'highway') - Number(b.kind === 'highway'))
const PATHS = ROADS.filter((r) => r.kind === 'path')
/** Wide ones first, so that a footpath over a road can be hit. */
const PRESSABLE = [...STREETS, ...PATHS]
/** The shapes that the buildings of the database will be tied to. */
const EXPECTED = new Set(LANDMARKS.flatMap((l) => l.footprints))

/** Everything that never changes. */
const Ground = memo(function Ground() {
  const { centre, halfWidth, halfStraight, laneBand } = TRACK
  const oval = (inset: number) => ({
    x: centre[0] - halfWidth + inset,
    y: centre[1] - halfStraight - halfWidth + inset,
    width: (halfWidth - inset) * 2,
    height: (halfStraight + halfWidth - inset) * 2,
    rx: halfWidth - inset,
  })
  const edge = path(mapOutline())
  return (
    // Roads and streams run on past the edge in the data.
    <g clipPath="url(#campus-map-edge)">
      <clipPath id="campus-map-edge">
        <polygon points={edge} />
      </clipPath>
      <polygon className="campus-map__land" points={edge} />
      {CAR_PARKS.map((lot) => (
        <polygon key={lot.id} className="campus-map__paved" points={path(lot.points)} />
      ))}
      <rect className="campus-map__track" {...oval(0)} />
      <rect className="campus-map__green" {...oval(laneBand)} />
      {COURTS.map(({ id, corner, size }) => (
        <rect key={id} className="campus-map__track" x={corner[0]} y={corner[1]} width={size[0]} height={size[1]} />
      ))}
      {WATERWAYS.map((w) => (
        <polyline key={w.id} className="campus-map__stream" points={path(w.points)} strokeWidth={w.width} />
      ))}
      {PONDS.map((p) => (
        <polygon key={p.id} className="campus-map__water" points={path(smoothLoop(p.points))} />
      ))}
      {STREETS.map((r) => (
        <polyline key={r.id} className={r.kind === 'highway' ? 'campus-map__kerb campus-map__kerb--highway' : 'campus-map__kerb'} points={path(r.points)} strokeWidth={r.width + 4} />
      ))}
      {STREETS.map((r) => (
        <polyline key={r.id} className={r.kind === 'highway' ? 'campus-map__road campus-map__road--highway' : 'campus-map__road'} points={path(r.points)} strokeWidth={r.width} />
      ))}
      {PATHS.map((r) => (
        <polyline key={r.id} className="campus-map__path" points={path(r.points)} strokeWidth={r.width} />
      ))}
    </g>
  )
})

export type MapLine = { id: string; points: MapPoint[]; kind: 'plain' | 'custom' }
/** A party on the map: along a stretch of road, or over the shapes of a building. */
export type MapParty = {
  id: string
  label: string
  icon: TablerIcon
  color: string
  /** Middle of the stretch, where its sign stands. The one of a building hangs on that building's marker. */
  road: { line: MapPoint[]; at: MapPoint; width: number } | null
  building: Building | null
  selected: boolean
  /** Whether students see it. */
  on: boolean
}
export type MapHandle = { show: (points: MapPoint[]) => void; home: () => void }

export type CampusMapProps = {
  buildings: Building[]
  selectedIds: string[]
  onPressBuilding: (building: Building) => void
  /** Set while a spot is being chosen. Presses then go to the ground, whatever is on it. */
  onPlace?: (at: MapPoint) => void
  /** The spot chosen so far. */
  pin?: MapPoint | null
  /** Where its small building will stand. */
  pinned?: AddedPlot | null
  /** Junctions to press, for routes. */
  junctions?: Place[]
  onPressJunction?: (place: Place) => void
  /** Numbers of the junctions and buildings on the route, by place id. */
  steps?: Map<string, string>
  lines?: MapLine[]
  /** A number by a building, such as how much goes on there. */
  counts?: Map<string, number>
  /** Set while roads can be pressed. It is told the nearest spot on the road. */
  onPressRoad?: (road: Road, at: MapPoint) => void
  parties?: MapParty[]
  onPressParty?: (id: string) => void
}

type Props = CampusMapProps & {
  /** Whether the buildings are still on their way. Light then crosses the campus. */
  loading: boolean
  /** Whether a building is being deleted. Its marker then shrinks away. */
  isGoing: (id: string) => boolean
  /** How much of the map the panel leaves free, from its left edge and `top` on, in CSS pixels. */
  freeOf: (box: { width: number; height: number }) => { top: number; width: number; height: number }
  ref: Ref<MapHandle>
}

/** Farther out than this the junctions are small dots, which would cover the buildings otherwise. */
const FAR = 0.4

/** The campus from above, to press buildings and junctions on. */
export function CampusMap({ buildings, loading, isGoing, selectedIds, onPressBuilding, onPlace, pin, pinned, junctions, onPressJunction, steps, lines = [], counts, onPressRoad, parties = [], onPressParty, freeOf, ref }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const view = useRef({ x: 0, y: 0, zoom: 0.5 })
  /** The frame a flight waits for, or 0 when the map is not on its way anywhere. */
  const flight = useRef(0)
  const pointers = useRef(new Map<number, [number, number]>())
  const travelled = useRef(0)
  const [far, setFar] = useState(false)

  const apply = useCallback(() => {
    const { x, y, zoom } = view.current
    layer.current?.style.setProperty('transform', `translate(${x}px, ${y}px) scale(${zoom})`)
    layer.current?.style.setProperty('--unzoom', String(1 / zoom))
    setFar(zoom < FAR)
  }, [])

  const flyTo = useCallback(
    (goal: { x: number; y: number; zoom: number }, slow = true) => {
      cancelAnimationFrame(flight.current)
      const from = { ...view.current }
      const start = performance.now()
      const length = slow && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 620 : 0
      const step = (now: number) => {
        const t = length ? Math.min(1, Math.max(0, (now - start) / length)) : 1
        const ease = 1 - (1 - t) ** 4
        const mix = (a: number, b: number) => a + (b - a) * ease
        view.current = { x: mix(from.x, goal.x), y: mix(from.y, goal.y), zoom: mix(from.zoom, goal.zoom) }
        apply()
        flight.current = t < 1 ? requestAnimationFrame(step) : 0
      }
      if (length) flight.current = requestAnimationFrame(step)
      else step(start)
    },
    [apply],
  )

  const fit = useCallback(
    ([west, north, east, south]: typeof HOME, most: number, slow = true) => {
      const box = root.current?.getBoundingClientRect()
      if (!box) return
      const { top, width, height } = freeOf(box)
      const zoom = Math.min(most, Math.max(FARTHEST, Math.min(width / (east - west), height / (south - north))))
      flyTo({ x: width / 2 - ((west + east) / 2) * zoom, y: top + height / 2 - ((north + south) / 2) * zoom, zoom }, slow)
    },
    [flyTo, freeOf],
  )

  useImperativeHandle(
    ref,
    () => ({
      home: () => fit(HOME, NEAREST),
      show: (points) => {
        const xs = points.map(([x]) => x)
        const ys = points.map(([, y]) => y)
        const around = points.length > 1 ? 130 : 190
        fit([Math.min(...xs) - around, Math.min(...ys) - around, Math.max(...xs) + around, Math.max(...ys) + around], 1.6)
      },
    }),
    [fit],
  )

  const zoomAt = useCallback(
    (x: number, y: number, by: number, slow = false) => {
      const now = view.current
      const zoom = Math.min(NEAREST, Math.max(FARTHEST, now.zoom * by))
      const share = zoom / now.zoom
      flyTo({ x: x - (x - now.x) * share, y: y - (y - now.y) * share, zoom }, slow)
    },
    [flyTo],
  )

  useEffect(() => {
    const node = root.current
    if (!node) return
    fit(HOME, NEAREST, false)
    const onWheel = (event: WheelEvent) => {
      // React listens passively, which could not keep the page from moving.
      event.preventDefault()
      const box = node.getBoundingClientRect()
      zoomAt(event.clientX - box.left, event.clientY - box.top, Math.exp(-pixelsDown(event) * 0.0016))
    }
    // The rest of a swipe from before the map set off somewhere must not stop it.
    const isRunOut = (fresh: boolean) => flight.current !== 0 && !fresh
    const unwatch = watchTrackpad([node], {
      onSlide: (dx, dy, { fresh }) => {
        if (isRunOut(fresh)) return
        const { width, height } = node.getBoundingClientRect()
        const { x, y, zoom } = view.current
        // A swipe runs on by itself, so the map stops before it is out of sight.
        const keep = (at: number, size: number, from: number, length: number) => Math.min(size / 2 - from * zoom, Math.max(size / 2 - (from + length) * zoom, at))
        flyTo({ x: keep(x - dx, width, MAP_X, MAP_W), y: keep(y - dy, height, MAP_Y, MAP_H), zoom }, false)
      },
      onPinch: (nearer, x, y, { fresh }) => {
        if (isRunOut(fresh)) return
        const box = node.getBoundingClientRect()
        zoomAt(x - box.left, y - box.top, nearer)
      },
    })
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      cancelAnimationFrame(flight.current)
      flight.current = 0
      unwatch()
      node.removeEventListener('wheel', onWheel)
    }
  }, [fit, flyTo, zoomAt])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    if (pointers.current.size === 0) travelled.current = 0
    pointers.current.set(event.pointerId, [event.clientX, event.clientY])
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const last = pointers.current.get(event.pointerId)
    if (!last) return
    const here: [number, number] = [event.clientX, event.clientY]
    const others = [...pointers.current].filter(([id]) => id !== event.pointerId).map(([, at]) => at)
    pointers.current.set(event.pointerId, here)
    travelled.current += Math.hypot(here[0] - last[0], here[1] - last[1])
    if (travelled.current < DRAG_LIMIT) return
    // Only now, or a plain press would land on the map and not on what is under it.
    event.currentTarget.setPointerCapture(event.pointerId)
    cancelAnimationFrame(flight.current)
    flight.current = 0
    const box = event.currentTarget.getBoundingClientRect()
    if (others.length > 0) {
      const [other] = others
      const before = Math.hypot(last[0] - other[0], last[1] - other[1])
      const after = Math.hypot(here[0] - other[0], here[1] - other[1])
      if (before > 0) zoomAt((here[0] + other[0]) / 2 - box.left, (here[1] + other[1]) / 2 - box.top, after / before)
    }
    const share = 1 / (others.length + 1)
    view.current = { ...view.current, x: view.current.x + (here[0] - last[0]) * share, y: view.current.y + (here[1] - last[1]) * share }
    apply()
  }
  // On the window, since a press can end over the panel.
  useEffect(() => {
    const held = pointers.current
    const end = (event: globalThis.PointerEvent) => held.delete(event.pointerId)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [])

  const spotOf = (event: MouseEvent): MapPoint => {
    const box = root.current?.getBoundingClientRect() ?? new DOMRect()
    const { x, y, zoom } = view.current
    return [(event.clientX - box.left - x) / zoom, (event.clientY - box.top - y) / zoom]
  }
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (travelled.current >= DRAG_LIMIT && event.detail > 0) {
      event.stopPropagation()
      return
    }
    if (!onPlace) return
    event.stopPropagation()
    const spot = spotOf(event)
    // Nothing stands past the edge of the map.
    if (spot[0] < MAP_X || spot[0] > MAP_X + MAP_W || spot[1] < MAP_Y || spot[1] > MAP_Y + MAP_H) return
    onPlace(spot)
  }

  const zoomBy = (by: number) => {
    const box = root.current?.getBoundingClientRect()
    if (!box) return
    const { top, width, height } = freeOf(box)
    zoomAt(width / 2, top + height / 2, by, true)
  }
  const partyStyle = (owner?: Building) => (owner && partyAt.has(owner.id) ? ({ '--party': partyAt.get(owner.id)?.color } as CSSProperties) : undefined)
  const classOf = (owner?: Building) =>
    ['campus-map__building', owner && 'campus-map__building--named', owner && !owner.is_active && 'campus-map__building--off', owner && partyAt.has(owner.id) && 'campus-map__building--festive', owner && selectedIds.includes(owner.id) && 'campus-map__building--selected', owner && isGoing(owner.id) && 'campus-map__building--going'].filter(Boolean).join(' ')
  const partyAt = new Map(parties.flatMap((p) => (p.building ? [[p.building.id, p] as const] : [])))
  const ownerOf = new Map(buildings.flatMap((b) => b.shapes.map((id) => [id, b] as const)))

  return (
    <div className={far ? 'campus-map campus-map--far' : 'campus-map'}>
      <div
        ref={root}
        className={onPlace ? 'campus-map__stage campus-map__stage--placing' : 'campus-map__stage'}
        data-testid="campus-map-content"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onClickCapture={onClickCapture}
      >
        <div ref={layer} className="campus-map__layer">
          <svg className="campus-map__drawing" style={{ left: MAP_X, top: MAP_Y }} width={MAP_W} height={MAP_H} viewBox={`${MAP_X} ${MAP_Y} ${MAP_W} ${MAP_H}`} aria-hidden="true">
            <Ground />
            {onPressRoad &&
              PRESSABLE.map((road) => <polyline key={road.id} className="campus-map__reach" points={path(road.points)} strokeWidth={Math.max(road.width + 8, 26)} onClick={(event) => onPressRoad(road, alongLine(road.points, spotOf(event)).at)} />)}
            {parties.map(
              ({ id, road, color, selected, on }) =>
                road && (
                  <g key={id} className={['campus-map__party', selected && 'campus-map__party--selected', !on && 'campus-map__party--off'].filter(Boolean).join(' ')} style={{ '--party': color } as CSSProperties} onClick={() => onPressParty?.(id)}>
                    <polyline className="campus-map__party-edge" points={path(road.line)} strokeWidth={road.width + 12} />
                    <polyline className="campus-map__party-road" points={path(road.line)} strokeWidth={road.width + 4} />
                    <polyline className="campus-map__party-dots" points={path(road.line)} strokeWidth={road.width * 0.5} />
                  </g>
                ),
            )}
            {BUILDINGS.map(({ id, points }) => {
              const owner = ownerOf.get(id)
              if (!loading || !EXPECTED.has(id)) return <polygon key={id} className={classOf(owner)} style={partyStyle(owner)} points={path(points)} onClick={owner && (() => onPressBuilding(owner))} />
              // The light comes from the west.
              return <polygon key={id} className="campus-map__building campus-map__building--awaited" style={{ '--along': ((points[0][0] - HOME[0]) / (HOME[2] - HOME[0])).toFixed(2) } as CSSProperties} points={path(points)} />
            })}
            {buildings.map((b) => b.plot && <polygon key={b.id} className={classOf(b)} style={partyStyle(b)} points={path(b.plot.walls)} onClick={() => onPressBuilding(b)} />)}
            {pinned && <polygon key={path(pinned.walls)} className="campus-map__building campus-map__building--coming" points={path(pinned.walls)} />}
            {lines.map(({ id, points, kind }) => (
              // Drawn anew when it changes, from its start to its end.
              <polyline key={`${id}-${points.length}-${path(points.slice(0, 3))}`} className={kind === 'custom' ? 'campus-map__line campus-map__line--custom' : 'campus-map__line'} points={path(points)} pathLength={1} />
            ))}
          </svg>

          {junctions?.map((place) => {
            const step = steps?.get(place.id)
            return (
              <button
                key={place.id}
                type="button"
                className={step ? 'campus-map__junction campus-map__junction--picked' : 'campus-map__junction'}
                style={{ left: place.at[0], top: place.at[1] }}
                aria-label={`Point ${place.label}`}
                aria-pressed={Boolean(step)}
                data-testid={`campus-map-junction-item-${place.label}`}
                onClick={() => onPressJunction?.(place)}
              >
                <span className="campus-map__dot">{place.label}</span>
              </button>
            )
          })}

          {buildings.map((building, i) => {
            const at = building.plot?.centre ?? building.at
            if (!at) return null
            const { id, codes, name, icon, is_active: on } = building
            const letters = lettersFor({ icon, codes: codes.map((c) => c.code) })
            const count = counts?.get(id) ?? 0
            const party = partyAt.get(id)
            const className = ['campus-map__marker', selectedIds.includes(id) && 'campus-map__marker--selected', !on && 'campus-map__marker--off', isGoing(id) && 'campus-map__marker--going', letters.length === 0 && 'campus-map__marker--minor']
            return (
              <button
                key={id}
                type="button"
                className={className.filter(Boolean).join(' ')}
                style={{ left: at[0], top: at[1], '--turn': i } as CSSProperties}
                aria-label={[name, ...codes.map((c) => c.code), party?.label, !on && 'hidden from students'].filter(Boolean).join(', ')}
                aria-pressed={selectedIds.includes(id)}
                data-testid={`campus-map-building-item-${building.slug}`}
                onClick={() => onPressBuilding(building)}
              >
                <span className="campus-map__tag">
                  {letters.length > 0 ? <CodeStack codes={letters} /> : <SignIcon of={building} className="campus-map__icon" stroke={1.9} />}
                  <span className="campus-map__label" aria-hidden="true">
                    <span className="campus-map__name">{name}</span>
                  </span>
                  {count > 0 && (
                    <span key={count} className="campus-map__count">
                      {count}
                    </span>
                  )}
                  {party && (
                    <span key={party.color} className={party.on ? 'campus-map__cheer' : 'campus-map__cheer campus-map__cheer--off'} style={{ '--party': party.color } as CSSProperties}>
                      <party.icon className="campus-map__cheer-icon" stroke={2.2} aria-hidden="true" />
                    </span>
                  )}
                </span>
              </button>
            )
          })}

          {parties.map(
            ({ id, road, label, icon: Icon, color, selected, on }) =>
              road && (
                <button
                  key={id}
                  type="button"
                  className={selected ? 'campus-map__feast campus-map__feast--selected' : 'campus-map__feast'}
                  style={{ left: road.at[0], top: road.at[1], '--party': color } as CSSProperties}
                  aria-label={[label, !on && 'hidden from students'].filter(Boolean).join(', ')}
                  aria-pressed={selected}
                  data-testid={`campus-map-party-item-${id}`}
                  onClick={() => onPressParty?.(id)}
                >
                  <span key={color} className={on ? 'campus-map__sign' : 'campus-map__sign campus-map__sign--off'}>
                    <Icon className="campus-map__icon" stroke={2} aria-hidden="true" />
                  </span>
                </button>
              ),
          )}

          {pin && (
            <span key={pin.join()} className="campus-map__pin" style={{ left: pin[0], top: pin[1] }} data-testid="campus-map-pin-content">
              <span className="campus-map__drop" />
            </span>
          )}
        </div>
      </div>

      <div className="campus-map__tools" role="group" aria-label="Map view">
        <button type="button" className="campus-map__tool" aria-label="Zoom in" data-testid="campus-map-zoom-in-button" onClick={() => zoomBy(1.5)}>
          <IconPlus className="campus-map__tool-icon" stroke={1.9} aria-hidden="true" />
        </button>
        <button type="button" className="campus-map__tool" aria-label="Zoom out" data-testid="campus-map-zoom-out-button" onClick={() => zoomBy(1 / 1.5)}>
          <IconMinus className="campus-map__tool-icon" stroke={1.9} aria-hidden="true" />
        </button>
        <button type="button" className="campus-map__tool" aria-label="Show the whole campus" data-testid="campus-map-home-button" onClick={() => fit(HOME, NEAREST)}>
          <IconFocusCentered className="campus-map__tool-icon" stroke={1.9} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
