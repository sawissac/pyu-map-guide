import { IconBarrierBlock, IconX } from '@tabler/icons-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Landmark } from '../data/campus'
import { useCampusData } from '../lib/campusData'
import { lettersFor } from '../lib/landmarkIcons'
import { CodeGroup } from './CodeGroup'
import { SignIcon } from './SignIcon'
import { FloorPlan } from './FloorPlan'
import './BuildingDetails.css'

type BuildingDetailsProps = {
  building: Landmark
  /** The room to open on, marked as found. Otherwise it opens on the ground floor. */
  room?: string
  onClose: () => void
}

/** Pop-up about one building: what it is, its floors, their rooms on a map, and what goes on there. */
export function BuildingDetails({ building, room, onClose }: BuildingDetailsProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { about, floors, rooms, uses, elsewhere = [] } = useCampusData().details[building.id] ?? {}
  const [floor, setFloor] = useState(() => Math.max(0, rooms?.findIndex((list) => room !== undefined && list.includes(room)) ?? 0))
  const onFloor = rooms?.[floor] ?? []
  const roomCount = rooms?.reduce((sum, list) => sum + list.length, 0)
  const letters = lettersFor(building)

  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      // Narrower without a floor map to make room for.
      className={floors ? 'building-details' : 'building-details building-details--plain'}
      aria-labelledby="building-details-name"
      data-testid="building-details-content"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // Escape is for this pop-up alone, not for the camera behind it.
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation()
      }}
      // Only the backdrop is the dialog itself; everything in it covers it.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="building-details__body">
        <header className="building-details__top">
          {letters.length > 1 ? (
            // The one place that shows every code, however many there are.
            <CodeGroup className="building-details__codes" codes={letters} most={letters.length} style={{ '--tint': building.roofColor } as CSSProperties} />
          ) : (
            <span className="building-details__badge" style={{ borderColor: building.roofColor }} aria-hidden="true">
              {letters[0] ?? <SignIcon of={building} className="building-details__badge-icon" stroke={1.75} />}
            </span>
          )}
          <div className="building-details__titles">
            <h2 id="building-details-name" className="building-details__name">
              {building.name}
            </h2>
            <p className="building-details__subtitle">
              {/* Each name breaks to the next line whole, not in the middle. */}
              {letters.length === 0 && building.codes && <span className="building-details__alias">{building.codes.join(', ')}</span>}
              <span className="building-details__alias">{building.detail}</span>
              {building.localName && <span className="building-details__alias">{building.localName}</span>}
            </p>
          </div>
          <button type="button" className="building-details__close" aria-label="Close" data-testid="building-details-close-button" onClick={onClose}>
            <IconX className="building-details__close-icon" stroke={1.9} aria-hidden="true" />
          </button>
        </header>

        <div className="building-details__info">
          <p className="building-details__about">{about ?? 'No description added yet.'}</p>
          <ul className="building-details__facts">
            {building.underConstruction && (
              <li className="building-details__fact building-details__fact--works" style={{ '--turn': 0 } as CSSProperties} data-testid="building-details-works-message">
                <IconBarrierBlock className="building-details__fact-icon" stroke={2} aria-hidden="true" />
                Under construction
              </li>
            )}
            <li className="building-details__fact" style={{ '--turn': 0 } as CSSProperties}>{floors ? `${floors} ${floors === 1 ? 'floor' : 'floors'}` : 'Floors not added'}</li>
            <li className="building-details__fact" style={{ '--turn': 1 } as CSSProperties}>{roomCount ? `${roomCount} ${roomCount === 1 ? 'room' : 'rooms'}` : 'Rooms not added'}</li>
          </ul>
          {elsewhere.length > 0 && (
            <p className="building-details__elsewhere" data-testid="building-details-elsewhere-message">
              {elsewhere.map(({ room, building: other, floor: on }) => `${room} is in ${other}, on floor ${on}.`).join(' ')}
            </p>
          )}
        </div>

        {floors && (
          <div className="building-details__plan">
            <div className="building-details__floors" role="group" aria-label="Floor">
              <span className="building-details__floors-label" aria-hidden="true">
                Floor
              </span>
              {Array.from({ length: floors }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  className={i === floor ? 'building-details__floor building-details__floor--selected' : 'building-details__floor'}
                  style={{ '--turn': i } as CSSProperties}
                  aria-label={`Floor ${i + 1}`}
                  aria-pressed={i === floor}
                  data-testid={`building-details-floor-button-${i + 1}`}
                  onClick={() => setFloor(i)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            {rooms && onFloor.length > 0 ? (
              <FloorPlan floors={rooms} uses={uses} floor={floor} wanted={room} onFloorChange={setFloor} />
            ) : (
              <p className="building-details__empty">Rooms are not added yet.</p>
            )}
          </div>
        )}
      </div>
    </dialog>
  )
}
