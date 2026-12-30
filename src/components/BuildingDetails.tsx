import { IconArrowLeft, IconBarrierBlock, IconX } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import type { Landmark } from '../data/campus'
import { useCampusData } from '../lib/campusData'
import { FloorPlan } from './FloorPlan'
import './BuildingDetails.css'

type BuildingDetailsProps = {
  /** The building last asked about. It stays while the sidebar slides away. */
  building?: Landmark
  /** The room to open on, marked as found. Otherwise it opens at the top. */
  room?: string
  open: boolean
  /** Goes back to the list of buildings. */
  onBack: () => void
  onClose: () => void
}

/** Pixels between a room brought into view and the bottom edge, where the list fades out. */
const CLEAR_OF_FADE = 56

const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`

/** Sidebar about one building, in the place of the list: what it is, and its rooms floor by floor. Fills the box its parent gives it. */
export function BuildingDetails({ building, room, open, onBack, onClose }: BuildingDetailsProps) {
  const back = useRef<HTMLButtonElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const wanted = useRef<HTMLLIElement>(null)
  const { about, floors, rooms = [], uses, elsewhere = [] } = useCampusData().details[building?.id ?? ''] ?? {}
  const roomCount = rooms.flat().length
  const size = [floors && counted(floors, 'floor'), roomCount > 0 && counted(roomCount, 'room')].filter(Boolean).join(', ')

  useEffect(() => {
    if (open) back.current?.focus({ preventScroll: true })
  }, [open])

  // It starts from the building's name, wherever the last one was left, and goes no further down than the room asked for.
  useEffect(() => {
    if (!open || !scroller.current) return
    scroller.current.scrollTop = 0
    if (!wanted.current) return
    // Not scrollIntoView, which would move the page along with it while the sidebar is still sliding in.
    const hidden = wanted.current.getBoundingClientRect().bottom - scroller.current.getBoundingClientRect().bottom + CLEAR_OF_FADE
    if (hidden > 0) scroller.current.scrollTop = hidden
  }, [open, room, building?.id])

  return (
    <aside
      id="building-details-sheet"
      className={open ? 'building-details building-details--open' : 'building-details'}
      aria-labelledby="building-details-name"
      inert={!open}
      data-testid="building-details-content"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onBack()
      }}
    >
      <div className="building-details__top">
        <button ref={back} type="button" className="building-details__back" data-testid="building-details-back-button" onClick={onBack}>
          <IconArrowLeft className="building-details__back-icon" stroke={1.9} aria-hidden="true" />
          Buildings
        </button>
        <button type="button" className="building-details__close" aria-label="Close" data-testid="building-details-close-button" onClick={onClose}>
          <IconX className="building-details__close-icon" stroke={1.9} aria-hidden="true" />
        </button>
      </div>

      {building && (
        <div key={building.id} ref={scroller} className="building-details__body">
          <h2 id="building-details-name" className="building-details__name">
            {building.name}
          </h2>
          <p className="building-details__subtitle">
            {[...(building.codes ?? []), building.detail].join(', ')}
            {building.localName && <span className="building-details__local-name">{building.localName}</span>}
          </p>
          {building.underConstruction && (
            <p className="building-details__works" data-testid="building-details-works-message">
              <IconBarrierBlock className="building-details__works-icon" stroke={2} aria-hidden="true" />
              Under construction
            </p>
          )}
          {about && <p className="building-details__about">{about}</p>}
          {size && <p className="building-details__size">{size}</p>}
          {elsewhere.length > 0 && (
            <p className="building-details__elsewhere" data-testid="building-details-elsewhere-message">
              {elsewhere.map(({ room: away, building: other, floor: on }) => `${away} is in ${other}, on floor ${on}.`).join(' ')}
            </p>
          )}
          {roomCount > 0 ? (
            <div className="building-details__rooms">
              <FloorPlan key={room} floors={rooms} uses={uses} wanted={room} wantedRef={wanted} />
            </div>
          ) : (
            <p className="building-details__empty">Rooms are not added yet.</p>
          )}
        </div>
      )}
    </aside>
  )
}
