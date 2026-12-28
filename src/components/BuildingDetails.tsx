import { IconX } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { BUILDING_DETAILS } from '../data/buildingDetails'
import type { Landmark } from '../data/campus'
import { LANDMARK_ICONS } from '../lib/landmarkIcons'
import { FloorPlan } from './FloorPlan'
import './BuildingDetails.css'

type BuildingDetailsProps = {
  building: Landmark
  onClose: () => void
}

/** Pop-up about one building: what it is, its floors, their rooms on a map, and what goes on there. */
export function BuildingDetails({ building, onClose }: BuildingDetailsProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [floor, setFloor] = useState(0)
  const { about, floors, rooms } = BUILDING_DETAILS[building.id] ?? {}
  const onFloor = rooms?.[floor] ?? []
  const roomCount = rooms?.reduce((sum, list) => sum + list.length, 0)
  const Icon = LANDMARK_ICONS[building.use]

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
          <span className="building-details__badge" style={{ borderColor: building.roofColor }} aria-hidden="true">
            {building.code ?? <Icon className="building-details__badge-icon" stroke={1.75} />}
          </span>
          <div className="building-details__titles">
            <h2 id="building-details-name" className="building-details__name">
              {building.name}
            </h2>
            <p className="building-details__subtitle">
              {/* Each name breaks to the next line whole, not in the middle. */}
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
            <li className="building-details__fact">{floors ? `${floors} floors` : 'Floors not added'}</li>
            <li className="building-details__fact">{roomCount ? `${roomCount} rooms` : 'Rooms not added'}</li>
          </ul>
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
              <FloorPlan floors={rooms} place={[building.name, building.code].filter(Boolean).join(' · ')} floor={floor} onFloorChange={setFloor} />
            ) : (
              <p className="building-details__empty">Rooms are not added yet.</p>
            )}
          </div>
        )}
      </div>
    </dialog>
  )
}
