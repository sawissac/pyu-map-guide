import { IconCalendarEvent, IconClock, IconDoor, IconSearch, IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Activity } from '../data/activities'
import { formatHours } from '../lib/campusClock'
import { useCampusData } from '../lib/campusData'
import './ActivityPanel.css'

type ActivityPanelProps = {
  /** The activity shown on the map, which stands out. */
  selectedId: string | null
  onSelect: (activity: Activity) => void
  open: boolean
  onClose: () => void
}

/** Puts all that belongs to one activity together, as it has an entry for every room and hours. */
function byName(activities: Activity[]): Activity[][] {
  const groups = new Map<string, Activity[]>()
  for (const activity of activities) groups.set(activity.name, [...(groups.get(activity.name) ?? []), activity])
  return [...groups.values()]
}

/** The times of one activity, room by room, earliest first. The same hours on another day are written once, as days are not shown. */
function byRoom(entries: Activity[]): { room?: string; times: string[] }[] {
  const rooms = new Map<string | undefined, Set<string>>()
  for (const { room, hours } of [...entries].sort((a, b) => (a.hours?.from ?? 0) - (b.hours?.from ?? 0))) {
    const times = rooms.get(room) ?? new Set()
    rooms.set(room, times)
    if (hours) times.add(formatHours(hours))
    // Next to other times, one without hours has to say so.
    else if (entries.length > 1) times.add('All day')
  }
  return [...rooms].map(([room, times]) => ({ room, times: [...times] }))
}

/** Sidebar with what goes on around the campus. Fills the box its parent gives it. */
export function ActivityPanel({ selectedId, onSelect, open, onClose }: ActivityPanelProps) {
  const close = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')

  const data = useCampusData()
  /** The buildings with something going on, each with its activities. */
  const busy = useMemo(
    () => data.landmarks.map((place) => ({ place, activities: data.activities.filter((a) => a.landmarkId === place.id) })).filter(({ activities }) => activities.length > 0),
    [data],
  )

  const words = query.trim().toLowerCase()
  const found = busy.map(({ place, activities }) => ({
    place,
    activities: activities.filter((a) => `${a.name} ${a.detail} ${a.room ?? ''} ${place.codes?.join(' ') ?? ''} ${place.name} ${place.detail}`.toLowerCase().includes(words)),
  })).filter(({ activities }) => activities.length > 0)

  useEffect(() => {
    if (open) close.current?.focus({ preventScroll: true })
  }, [open])

  return (
    <aside
      id="activity-panel-sheet"
      className={open ? 'activity-panel activity-panel--open' : 'activity-panel'}
      aria-label="Activity"
      inert={!open}
      data-testid="activity-panel-content"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <div className="activity-panel__top">
        <h2 className="activity-panel__heading">Activity</h2>
        <button ref={close} type="button" className="activity-panel__close" data-testid="activity-panel-close-button" onClick={onClose}>
          <IconX className="activity-panel__close-icon" stroke={1.9} aria-hidden="true" />
          Close
        </button>
      </div>
      <div className="activity-panel__search">
        <IconSearch className="activity-panel__search-icon" stroke={2} aria-hidden="true" />
        <input
          type="text"
          className="activity-panel__input"
          value={query}
          placeholder="Name or building"
          aria-label="Search activities"
          autoComplete="off"
          spellCheck={false}
          data-testid="activity-panel-search-input"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            const first = found[0]?.activities[0]
            if (event.key === 'Enter' && words && first) onSelect(first)
            // The first press of Escape clears the words, the next closes the sidebar.
            if (event.key === 'Escape' && query) {
              event.stopPropagation()
              setQuery('')
            }
          }}
        />
      </div>
      <div className="activity-panel__list" data-testid="activity-panel-list">
        {found.length === 0 && (
          <p className="activity-panel__empty" data-testid="activity-panel-empty-message">
            {busy.length === 0 ? 'There are no activities yet.' : `Nothing matches “${query.trim()}”.`}
          </p>
        )}
        {found.map(({ place, activities }) => (
          <section key={place.id} className="activity-panel__section">
            <h3 className="activity-panel__section-title">{[...(place.codes ?? []), place.detail].join(' · ')}</h3>
            <ul className="activity-panel__items">
              {byName(activities).map((entries, order) => {
                const [activity] = entries
                const selected = activity.id === selectedId
                return (
                  <li
                    key={activity.id}
                    className={selected ? 'activity-panel__item activity-panel__item--selected' : 'activity-panel__item'}
                    style={{ '--order': order } as CSSProperties}
                  >
                    <button
                      type="button"
                      className="activity-panel__button"
                      aria-pressed={selected}
                      data-testid={`activity-panel-item-${activity.id}`}
                      onClick={() => onSelect(activity)}
                    >
                      <span className="activity-panel__badge">
                        <IconCalendarEvent className="activity-panel__badge-icon" stroke={1.75} aria-hidden="true" />
                      </span>
                      <span className="activity-panel__names">
                        <span className="activity-panel__name">{activity.name}</span>
                        <span className="activity-panel__detail">{activity.detail}</span>
                        <span className="activity-panel__places">
                          {byRoom(entries).map(({ room, times }) => (
                            <span key={room ?? ''} className="activity-panel__place">
                              {room && (
                                <span className="activity-panel__when">
                                  <IconDoor className="activity-panel__when-icon" stroke={2} aria-hidden="true" />
                                  Room {room}
                                </span>
                              )}
                              {times.length > 0 && (
                                <span className="activity-panel__when">
                                  <IconClock className="activity-panel__when-icon" stroke={2} aria-hidden="true" />
                                  <span className="activity-panel__times">
                                    {times.map((time) => (
                                      <span key={time} className="activity-panel__time">
                                        {time}
                                      </span>
                                    ))}
                                  </span>
                                </span>
                              )}
                            </span>
                          ))}
                        </span>
                      </span>
                    </button>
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
