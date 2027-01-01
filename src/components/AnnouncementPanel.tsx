import { IconX } from '@tabler/icons-react'
import { useEffect, useRef, type CSSProperties } from 'react'
import { formatDay } from '../lib/campusClock'
import { useCampusData } from '../lib/campusData'
import { markRead } from '../lib/readAnnouncements'
import './AnnouncementPanel.css'

/** Sidebar with what the admins announce, newest first. Seen here, they no longer come up on the map. Fills the box its parent gives it. */
export function AnnouncementPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null)
  const { announcements } = useCampusData()

  useEffect(() => {
    if (open) close.current?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (open) markRead(announcements.map((a) => a.id))
  }, [open, announcements])

  return (
    <aside
      id="announcement-panel-sheet"
      className={open ? 'announcement-panel announcement-panel--open' : 'announcement-panel'}
      aria-label="Announcements"
      inert={!open}
      data-testid="announcement-panel-content"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <div className="announcement-panel__top">
        <h2 className="announcement-panel__heading">Announcements</h2>
        <button ref={close} type="button" className="announcement-panel__close" data-testid="announcement-panel-close-button" onClick={onClose}>
          <IconX className="announcement-panel__close-icon" stroke={1.9} aria-hidden="true" />
          Close
        </button>
      </div>
      {announcements.length === 0 ? (
        <p className="announcement-panel__empty" data-testid="announcement-panel-empty-message">
          There are no announcements now.
        </p>
      ) : (
        <ul className="announcement-panel__list" data-testid="announcement-panel-list">
          {announcements.map((a, order) => (
            <li key={a.id} className="announcement-panel__item" style={{ '--order': Math.min(order, 8) } as CSSProperties} data-testid={`announcement-panel-item-${a.id}`}>
              <h3 className="announcement-panel__title">{a.title}</h3>
              <p className="announcement-panel__day">{formatDay(a.on)}</p>
              {a.message && <p className="announcement-panel__message">{a.message}</p>}
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
