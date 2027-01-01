import { IconSpeakerphone, IconX } from '@tabler/icons-react'
import type { Announcement } from '../lib/campusData'
import './AnnouncementBanner.css'

type AnnouncementBannerProps = {
  /** The ones the visitor has not seen, newest first. At least one. */
  unread: Announcement[]
  /** Opens all announcements. */
  onOpen: () => void
  /** Puts these away without opening them. */
  onDismiss: () => void
}

/** Brings up the newest announcement over the map. */
export function AnnouncementBanner({ unread, onOpen, onDismiss }: AnnouncementBannerProps) {
  const [newest] = unread
  return (
    <section key={newest.id} className="announcement-banner" aria-label="New announcement" data-testid="announcement-banner-content">
      <button type="button" className="announcement-banner__open" data-testid="announcement-banner-open-button" onClick={onOpen}>
        <span className="announcement-banner__badge">
          <IconSpeakerphone className="announcement-banner__badge-icon" stroke={1.75} aria-hidden="true" />
        </span>
        <span className="announcement-banner__text">
          <span className="announcement-banner__title" role="status">
            {newest.title}
          </span>
          {newest.message && <span className="announcement-banner__message">{newest.message}</span>}
          {unread.length > 1 && <span className="announcement-banner__more">{unread.length - 1} more</span>}
        </span>
      </button>
      <button type="button" className="announcement-banner__close" aria-label="Dismiss" data-testid="announcement-banner-close-button" onClick={onDismiss}>
        <IconX className="announcement-banner__close-icon" stroke={2} aria-hidden="true" />
      </button>
    </section>
  )
}
