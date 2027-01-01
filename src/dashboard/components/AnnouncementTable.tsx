import type { CSSProperties } from 'react'
import { campusDay, formatDay } from '../../lib/campusClock'
import type { Announcement } from '../lib/campus'
import { today } from '../lib/times'
import type { Tools } from '../lib/tools'
import { useShowing } from '../lib/useShowing'
import './AnnouncementTable.css'
import { Awaited } from './Skeleton'
import { Switch } from './Switch'

type AnnouncementTableProps = {
  tools: Tools
  /** The one whose form is open beside the table. */
  openId: string | null
  onOpen: (id: string) => void
}

/** Every announcement in rows, newest first, each with a switch that puts it on the map or takes it off. */
export function AnnouncementTable({ tools, openId, onOpen }: AnnouncementTableProps) {
  const { campus, loading, phaseOf } = tools
  const showing = useShowing('announcements', tools)
  const now = today()
  const isOver = (a: Announcement) => a.ends_on !== null && a.ends_on < now

  return (
    <div className="announcement-table">
      <Awaited waiting={loading} kind="card" count={4}>
        {campus.announcements.length === 0 ? (
          <p className="announcement-table__empty" data-testid="announcement-table-empty-message">
            No announcements yet. The first one you add shows on the map right away.
          </p>
        ) : (
          <table className="announcement-table__table" data-testid="announcement-table-list">
            <thead>
              <tr>
                <th scope="col" className="announcement-table__head">
                  Announcement
                </th>
                <th scope="col" className="announcement-table__head announcement-table__head--day">
                  Added
                </th>
                <th scope="col" className="announcement-table__head announcement-table__head--day">
                  Last day
                </th>
                <th scope="col" className="announcement-table__head announcement-table__head--shown">
                  On map
                </th>
              </tr>
            </thead>
            <tbody>
              {campus.announcements.map((a, i) => {
                const selected = a.id === openId
                const going = phaseOf(a.id) === 'going'
                const look = ['announcement-table__row', selected && 'announcement-table__row--selected', (!showing.isOn(a) || isOver(a)) && 'announcement-table__row--idle', going && 'announcement-table__row--leaving'].filter(Boolean).join(' ')
                const open = () => {
                  // Its form would start from what it was before.
                  if (!showing.isBusy(a)) onOpen(a.id)
                }
                return (
                  <tr
                    key={a.id}
                    className={look}
                    style={{ '--turn': Math.min(i, 12) } as CSSProperties}
                    aria-current={selected || undefined}
                    inert={going}
                    data-testid={`announcement-table-row-${a.id}`}
                    onClick={(event) => {
                      // The buttons in it do their own thing.
                      if (!(event.target as Element).closest('button')) open()
                    }}
                  >
                    <td className="announcement-table__cell">
                      <button type="button" className="announcement-table__title" data-testid={`announcement-table-open-button-${a.id}`} onClick={open}>
                        {a.title}
                      </button>
                      {a.message && <span className="announcement-table__message">{a.message}</span>}
                      {isOver(a) && <span className="announcement-table__over">Over since {formatDay(a.ends_on ?? now)}</span>}
                    </td>
                    <td className="announcement-table__cell announcement-table__cell--day">{formatDay(campusDay(new Date(a.created_at)))}</td>
                    <td className="announcement-table__cell announcement-table__cell--day">{a.ends_on ? formatDay(a.ends_on) : 'No end'}</td>
                    <td className="announcement-table__cell">
                      <Switch
                        label={selected ? 'Change it in its form' : `Show ${a.title} on the map`}
                        on={showing.isOn(a)}
                        busy={showing.isBusy(a)}
                        // Its open form would not know of the change.
                        disabled={selected}
                        onChange={(on) => void showing.turn(a, on, `“${a.title}”`)}
                        data-testid={`announcement-table-shown-switch-${a.id}`}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Awaited>
    </div>
  )
}
