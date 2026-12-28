import { IconCalendarEvent, IconChevronRight, IconHeartFilled, IconInfoCircle } from '@tabler/icons-react'
import type { RefObject } from 'react'
import type { Landmark } from '../data/campus'
import { LANDMARK_ICONS } from '../lib/landmarkIcons'
import { useMarkerNode, type MarkerNodes } from '../lib/markerNodes'
import './BuildingMarker.css'

type BuildingMarkerProps = {
  building: Landmark
  /** Picked, or an end of the route. Stands out by its colour, and does not open for the pointer. */
  active: boolean
  /** Under the pointer, here or on the model. */
  hovered: boolean
  /** Shows the building's code, or its icon if it has none. Otherwise the marker is hidden until the building is hovered. */
  showCode: boolean
  /** Among the saved places. Marked with a heart. */
  saved: boolean
  /** Keeps the name away, for when the map has other things to show. */
  nameless: boolean
  onPick: (id: string) => void
  onHover: (id: string | null) => void
  /** Given while an activity held here is being shown, to mark the building with a chip saying so. */
  onShowActivity?: () => void
  /** Given for the picked building, to offer a button that opens its details. */
  onShowDetails?: () => void
  /** MarkerProjector moves the registered nodes to stay over their buildings. */
  nodes: RefObject<MarkerNodes>
}

/** Code or icon over a building. It opens into a tag with the name while a building that is not picked is hovered. */
export function BuildingMarker({ building, active, hovered, showCode, saved, nameless, onPick, onHover, onShowActivity, onShowDetails, nodes }: BuildingMarkerProps) {
  const { id, name, code } = building
  const register = useMarkerNode(id, nodes)
  const Icon = LANDMARK_ICONS[building.use]
  // Under an activity a building always says which it is, even with codes switched off.
  const coded = showCode || onShowActivity !== undefined
  const className = [
    'building-marker',
    // Close up, the pointer nearly always rests on the picked building, which would keep its name open.
    !nameless && hovered && !active && 'building-marker--open',
    active && 'building-marker--active',
    coded && code && 'building-marker--coded',
    !coded && (!hovered || active) && 'building-marker--hidden',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div ref={register} className={className}>
      <button
        type="button"
        className="building-marker__tag"
        aria-label={[name, code, saved && 'saved'].filter(Boolean).join(', ')}
        aria-pressed={active}
        data-testid={`building-marker-item-${id}`}
        onClick={() => onPick(id)}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') onHover(id)
        }}
        onPointerLeave={() => onHover(null)}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) onHover(id)
        }}
        onBlur={() => onHover(null)}
      >
        <span className="building-marker__face">
          <Icon className="building-marker__icon" stroke={1.9} aria-hidden="true" />
          {code && <span className="building-marker__code">{code}</span>}
        </span>
        <span className="building-marker__label">
          <span className="building-marker__name">{name}</span>
        </span>
        {saved && <IconHeartFilled className="building-marker__heart" aria-hidden="true" />}
      </button>
      <span className="building-marker__stem" aria-hidden="true" />
      {/* After the tag, which MarkerProjector takes to be the first child. */}
      {onShowDetails && (
        <button type="button" className="building-marker__chip" data-testid={`building-marker-details-button-${id}`} onClick={onShowDetails}>
          <IconInfoCircle className="building-marker__chip-icon" stroke={2} aria-hidden="true" />
          Details
          <IconChevronRight className="building-marker__chip-arrow" stroke={2.5} aria-hidden="true" />
        </button>
      )}
      {onShowActivity && (
        <button
          type="button"
          className="building-marker__chip building-marker__chip--activity"
          aria-label={`Activity at ${name}`}
          data-testid={`building-marker-activity-button-${id}`}
          onClick={onShowActivity}
        >
          <IconCalendarEvent className="building-marker__chip-icon" stroke={2} aria-hidden="true" />
          Activity
        </button>
      )}
    </div>
  )
}
