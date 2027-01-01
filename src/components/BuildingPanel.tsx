import { IconBarrierBlock, IconChevronRight, IconHeart, IconHeartFilled, IconMapPin, IconSearch, IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Landmark } from '../data/campus'
import { answersTo, buildingOfRoom, coursesFor, roomFor, useCampusData } from '../lib/campusData'
import { useHearts } from '../lib/hearts'
import { lettersFor } from '../lib/landmarkIcons'
import { useMorph } from '../lib/motion'
import { CodeGroup } from './CodeGroup'
import { SignIcon } from './SignIcon'
import './BuildingPanel.css'

/** Buildings with a code first, in the order of their main codes; the rest keep the campus map's order. */
const listed = (buildings: Landmark[]) =>
  [...buildings].sort((a, b) =>
    a.codes?.length && b.codes?.length ? a.codes[0].localeCompare(b.codes[0]) : Number(Boolean(b.codes?.length)) - Number(Boolean(a.codes?.length)),
  )

/** Where the sidebar folds. The same width as in BuildingPanel.css. */
const narrowQuery = window.matchMedia('(max-width: 720px)')

/** The most courses listed at a time. Typing on leaves fewer. */
const COURSES = 6

const stillQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

/** 1.2K rather than 1234, as there is little room under the heart. */
const short = new Intl.NumberFormat('en', { notation: 'compact' })

type BuildingPanelProps = {
  selectedId: string | null
  /** Called for the picked building too, to let it go. `room` is the one that was searched for, if that is how it was found. */
  onSelect: (id: string, room?: string) => void
  /** Opens the details of a building, with its floors and rooms. `room` is as in onSelect. */
  onShowDetails: (id: string, room?: string) => void
  savedIds: readonly string[]
  onToggleSaved: (building: Landmark) => void
  open: boolean
  /** The details of a building lie over it. */
  behind: boolean
  onClose: () => void
  /** On a phone, leaves only the picked building, so the map can be seen and pressed. No effect on wider screens. */
  folded: boolean
  onFold: (folded: boolean) => void
}

/** Sidebar with the list of buildings. Fills the box its parent gives it. */
export function BuildingPanel({
  selectedId,
  onSelect,
  onShowDetails,
  savedIds,
  onToggleSaved,
  open,
  behind,
  onClose,
  folded,
  onFold,
}: BuildingPanelProps) {
  const panel = useRef<HTMLElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const selectedItem = useRef<HTMLLIElement>(null)
  /** What opens under the picked building. */
  const selectedMore = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')

  const data = useCampusData()
  const hearts = useHearts()
  const sections = useMemo(
    () => [
      { id: 'buildings', title: null, items: listed(data.buildings) },
      { id: 'places', title: 'Places nearby', items: data.places },
    ],
    [data],
  )

  const words = query.trim().toLowerCase()
  /** A room nobody listed yet still leads to the building with its code. */
  const unlisted = buildingOfRoom(data, query)
  const found = sections.map((section) => ({
    ...section,
    // Folded on a phone, the picked building shows even when the search does not match it.
    items: section.items.filter((b) => (folded && narrowQuery.matches && b.id === selectedId) || b.id === unlisted?.id || answersTo(data, b, query)),
  })).filter((section) => section.items.length > 0)

  const courses = coursesFor(data, query)
  const placeName = (id: string) => data.landmarks.find((l) => l.id === id)?.name

  const clearSearch = () => {
    setQuery('')
    search.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (open) close.current?.focus({ preventScroll: true })
  }, [open])

  // On a phone it is as tall as what is in it.
  useMorph(panel, open && narrowQuery.matches ? `${folded} ${selectedId}` : null)

  // A building picked on the model may be out of sight in the list.
  useEffect(() => {
    // Rolls there if the list was in view already.
    const behavior = open && wasOpen.current && !narrowQuery.matches && !stillQuery.matches ? 'smooth' : 'auto'
    wasOpen.current = open
    if (!open || !list.current || !selectedItem.current) return
    const view = list.current.getBoundingClientRect()
    const item = selectedItem.current.getBoundingClientRect()
    // It has only begun to open.
    const bottom = item.bottom + (selectedMore.current ? selectedMore.current.scrollHeight - selectedMore.current.offsetHeight : 0)
    if (item.top < view.top) list.current.scrollBy({ top: item.top - view.top - 8, behavior })
    else if (bottom > view.bottom - 48) list.current.scrollBy({ top: bottom - view.bottom + 52, behavior })
  }, [open, folded, selectedId])

  const panelClass = ['building-panel', open && 'building-panel--open', behind && 'building-panel--behind', folded && 'building-panel--folded'].filter(Boolean).join(' ')

  return (
    <aside
      ref={panel}
      id="building-panel-sheet"
      className={panelClass}
      aria-label="Buildings"
      inert={!open}
      data-testid="building-panel-content"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <div className="building-panel__top">
        <h2 className="building-panel__heading">Buildings</h2>
        <button
          type="button"
          className="building-panel__fold"
          aria-expanded={!folded}
          aria-controls="building-panel-list"
          data-testid="building-panel-fold-button"
          onClick={() => onFold(!folded)}
        >
          {folded ? 'Show list' : 'Use map'}
        </button>
        <button
          ref={close}
          type="button"
          className="building-panel__close"
          data-testid="building-panel-close-button"
          onClick={onClose}
        >
          <IconX className="building-panel__close-icon" stroke={1.9} aria-hidden="true" />
          <span className="building-panel__close-label">Close</span>
        </button>
      </div>
      <div className="building-panel__search">
        <IconSearch className="building-panel__search-icon" stroke={2} aria-hidden="true" />
        <input
          ref={search}
          type="text"
          className="building-panel__input"
          value={query}
          placeholder="Building, room or course code"
          enterKeyHint="search"
          aria-label="Search buildings, rooms and courses"
          autoComplete="off"
          spellCheck={false}
          data-testid="building-panel-search-input"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Folded, the picked building is in the list whether it fits or not.
            const first = found.flatMap((s) => s.items).find((b) => b.id === unlisted?.id || answersTo(data, b, query))
            // Picking the picked one again would let it go.
            const room = first && roomFor(data, first.id, query)
            const taught = first ? undefined : courses.find((c) => c.rooms.length > 0)?.rooms[0]
            if (event.key === 'Enter' && taught) onShowDetails(taught.landmarkId, taught.room)
            if (event.key === 'Enter' && words && first && (room || first.id !== selectedId)) onSelect(first.id, room)
            // The first press of Escape clears the words, the next closes the sidebar.
            if (event.key === 'Escape' && query) {
              event.stopPropagation()
              setQuery('')
            }
          }}
        />
        {query && (
          <button type="button" className="building-panel__erase" aria-label="Clear search" data-testid="building-panel-erase-button" onClick={clearSearch}>
            <IconX className="building-panel__erase-icon" stroke={2} aria-hidden="true" />
          </button>
        )}
      </div>
      <div ref={list} id="building-panel-list" className="building-panel__list" data-testid="building-panel-list">
        {courses.length > 0 && (
          <section className="building-panel__section">
            <h3 className="building-panel__section-title">
              Courses, {data.semester?.year} semester {data.semester?.number}
            </h3>
            <ul className="building-panel__courses" data-testid="building-panel-course-list">
              {courses.slice(0, COURSES).map((course) => (
                <li key={course.code} className="building-panel__course" data-testid={`building-panel-course-item-${course.code}`}>
                  <span className="building-panel__name">{course.code}</span>
                  <span className="building-panel__detail">{course.name}</span>
                  {course.rooms.length === 0 && <span className="building-panel__detail">No room yet</span>}
                  {course.rooms.map(({ room, floor, landmarkId }) => (
                    <button key={`${landmarkId} ${room}`} type="button" className="building-panel__room" data-testid={`building-panel-course-room-button-${course.code}-${room}`} onClick={() => onShowDetails(landmarkId, room)}>
                      <IconMapPin className="building-panel__room-icon" stroke={2} aria-hidden="true" />
                      <span className="building-panel__room-text">
                        Room {room}, floor {floor}
                        <span className="building-panel__room-place">{placeName(landmarkId)}</span>
                      </span>
                      <IconChevronRight className="building-panel__details-icon" stroke={2.25} aria-hidden="true" />
                    </button>
                  ))}
                </li>
              ))}
            </ul>
            {courses.length > COURSES && <p className="building-panel__empty">{courses.length - COURSES} more. Type more of the code.</p>}
          </section>
        )}
        {found.length === 0 && courses.length === 0 && (
          <p className="building-panel__empty" data-testid="building-panel-empty-message">
            Nothing matches “{query.trim()}”.
          </p>
        )}
        {found.map((section) => (
          <section key={section.id} className="building-panel__section">
            {(section.title ?? (courses.length > 0 && 'Buildings')) && <h3 className="building-panel__section-title">{section.title ?? 'Buildings'}</h3>}
            <ul className="building-panel__items">
              {section.items.map((building) => {
                const selected = building.id === selectedId
                const saved = savedIds.includes(building.id)
                const count = hearts?.[building.id] ?? 0
                const letters = lettersFor(building)
                // With an icon in their place, the codes go with the text.
                const detail = letters.length > 0 ? building.detail : [...(building.codes ?? []), building.detail].join(' · ')
                const room = roomFor(data, building.id, query)
                const listsRooms = data.details[building.id]?.rooms?.some((floor) => floor.length > 0)
                /** On the picked building, and on one found by its room. */
                const detailed = selected || room !== undefined
                const about = room
                  ? `Room ${room} is here`
                  : building.id === unlisted?.id
                    ? listsRooms
                      ? `Room ${unlisted.room} is not listed here`
                      : `The building of room ${unlisted.room}`
                    : detail
                return (
                  <li
                    key={building.id}
                    ref={selected ? selectedItem : undefined}
                    className={selected ? 'building-panel__item building-panel__item--selected' : 'building-panel__item'}
                  >
                    <button
                      type="button"
                      className="building-panel__button"
                      aria-pressed={selected}
                      data-testid={`building-panel-item-${building.id}`}
                      onClick={() => onSelect(building.id, room)}
                    >
                      {letters.length > 1 ? (
                        <CodeGroup className="building-panel__codes" codes={letters} style={{ '--tint': building.roofColor } as CSSProperties} />
                      ) : (
                        <span className="building-panel__badge" style={{ borderColor: building.roofColor }}>
                          {letters[0] ?? <SignIcon of={building} className="building-panel__badge-icon" stroke={1.75} />}
                        </span>
                      )}
                      <span className="building-panel__names">
                        <span className="building-panel__name">{building.name}</span>
                        <span className="building-panel__detail">{about}</span>
                        {building.underConstruction && (
                          <span className="building-panel__works" data-testid={`building-panel-works-message-${building.id}`}>
                            <IconBarrierBlock className="building-panel__works-icon" stroke={2} aria-hidden="true" />
                            Under construction
                          </span>
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={saved ? 'building-panel__save building-panel__save--saved' : 'building-panel__save'}
                      aria-pressed={saved}
                      aria-label={`Save ${building.name}, ${building.detail}${count > 0 ? `, ${count} ${count === 1 ? 'heart' : 'hearts'}` : ''}`}
                      data-testid={`building-panel-save-button-${building.id}`}
                      onClick={() => onToggleSaved(building)}
                    >
                      <IconHeart className="building-panel__heart" stroke={1.75} aria-hidden="true" />
                      <IconHeartFilled className="building-panel__heart building-panel__heart--full" aria-hidden="true" />
                      {count > 0 && (
                        <span key={count} className="building-panel__count" aria-hidden="true" data-testid={`building-panel-heart-count-${building.id}`}>
                          {short.format(count)}
                        </span>
                      )}
                    </button>
                    {/* Shops and stops have no details. */}
                    {section.id === 'buildings' && (
                      <div className={detailed ? 'building-panel__more building-panel__more--open' : 'building-panel__more'} inert={!detailed}>
                        <div ref={selected ? selectedMore : undefined} className="building-panel__more-inner">
                          <button
                            type="button"
                            className="building-panel__details"
                            data-testid={`building-panel-details-button-${building.id}`}
                            onClick={() => onShowDetails(building.id, room)}
                          >
                            {listsRooms ? 'View floors and rooms' : 'View details'}
                            <IconChevronRight className="building-panel__details-icon" stroke={2.25} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </aside>
  )
}
