import { IconCalendarEvent, IconClock, IconDoor, IconSearch, IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Activity } from '../data/activities'
import { formatDate, formatHours } from '../lib/campusClock'
import { useCampusData } from '../lib/campusData'
import './ActivityPanel.css'

type ActivityPanelProps = {
  /** The activity shown on the map, which stands out. */
  selectedId: string | null
  onSelect: (activity: Activity) => void
  open: boolean
  onClose: () => void
}

/** How many later dates of an activity are written out. */
const MOST_DATES = 3

/** Puts the times of one activity together: the next one, and the dates after it. */
function byName(activities: Activity[]): { activity: Activity; later: Activity[] }[] {
  const groups = new Map<string, Activity[]>()
  for (const activity of activities) groups.set(activity.name, [...(groups.get(activity.name) ?? []), activity])
  return [...groups.values()].map(([activity, ...later]) => ({ activity, later }))
}

const laterText = (later: Activity[]) => {
  const dates = later.slice(0, MOST_DATES).map((a) => formatDate(a.date ?? '') + (a.room !== later[0].room && a.room ? ` in ${a.room}` : ''))
  const left = later.length - dates.length
  return `Also ${dates.join('; ')}${left > 0 ? `; and ${left} more` : ''}`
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
            {busy.length === 0 ? 'Nothing is coming up at the moment.' : `Nothing matches “${query.trim()}”.`}
          </p>
        )}
        {found.map(({ place, activities }) => (
          <section key={place.id} className="activity-panel__section">
            <h3 className="activity-panel__section-title">{[...(place.codes ?? []), place.detail].join(' · ')}</h3>
            <ul className="activity-panel__items">
              {byName(activities).map(({ activity, later }, order) => {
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
                        {activity.room && (
                          <span className="activity-panel__when">
                            <IconDoor className="activity-panel__when-icon" stroke={2} aria-hidden="true" />
                            Room {activity.room}
                          </span>
                        )}
                        {activity.date && (
                          <span className="activity-panel__when">
                            <IconCalendarEvent className="activity-panel__when-icon" stroke={2} aria-hidden="true" />
                            {formatDate(activity.date)}
                          </span>
                        )}
                        {activity.hours && (
                          <span className="activity-panel__when">
                            <IconClock className="activity-panel__when-icon" stroke={2} aria-hidden="true" />
                            {formatHours(activity.hours)}
                          </span>
                        )}
                        {later.length > 0 && <span className="activity-panel__later">{laterText(later)}</span>}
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
