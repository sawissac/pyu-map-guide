import { IconHeartFilled } from '@tabler/icons-react'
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
  /** MarkerProjector moves the registered nodes to stay over their buildings. */
  nodes: RefObject<MarkerNodes>
}

/** Code or icon over a building. It opens into a tag with the name while a building that is not picked is hovered. */
export function BuildingMarker({ building, active, hovered, showCode, saved, nameless, onPick, onHover, nodes }: BuildingMarkerProps) {
  const { id, name, code } = building
  const register = useMarkerNode(id, nodes)
  const Icon = LANDMARK_ICONS[building.use]
  const className = [
    'building-marker',
    // Close up, the pointer nearly always rests on the picked building, which would keep its name open.
    !nameless && hovered && !active && 'building-marker--open',
    active && 'building-marker--active',
    showCode && code && 'building-marker--coded',
    !showCode && (!hovered || active) && 'building-marker--hidden',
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
    </div>
  )
}
