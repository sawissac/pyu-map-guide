import { IconAntenna } from '@tabler/icons-react'
import type { RefObject } from 'react'
import { useMarkerNode, type MarkerNodes } from '../lib/markerNodes'
import './TowerMarker.css'

type TowerMarkerProps = {
  id: string
  /** What the tower goes by among everything on the map that can be pressed. */
  placeId: string
  name: string
  /** How far off the real tower is. */
  distance: string
  /** Goes away together with the codes of the buildings, unless the tower is picked or hovered. */
  shown: boolean
  /** Whether a press does anything. If not, it goes to what lies under the tag. */
  pressable: boolean
  /** Picked, with the camera on it. Stands out by its colour, and says in full what it is. */
  active: boolean
  /** Under the pointer, here or on the model. */
  hovered: boolean
  onPick: (placeId: string) => void
  onHover: (placeId: string | null) => void
  /** MarkerProjector moves the registered nodes to stay over their masts. */
  nodes: RefObject<MarkerNodes>
}

/** A tag over a mast, saying what it is and how far away it really stands. A press takes the camera there. */
export function TowerMarker({ id, placeId, name, distance, shown, pressable, active, hovered, onPick, onHover, nodes }: TowerMarkerProps) {
  const register = useMarkerNode(placeId, nodes)
  const className = [
    'tower-marker',
    active && 'tower-marker--active',
    hovered && !active && 'tower-marker--hovered',
    !shown && !active && !hovered && 'tower-marker--hidden',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div ref={register} className={className}>
      <button
        type="button"
        className="tower-marker__tag"
        aria-label={`${name} tower, ${distance} from the chapel`}
        aria-pressed={active}
        disabled={!pressable}
        data-testid={`tower-marker-item-${id}`}
        onClick={() => onPick(placeId)}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') onHover(placeId)
        }}
        onPointerLeave={() => onHover(null)}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) onHover(placeId)
        }}
        onBlur={() => onHover(null)}
      >
        <IconAntenna className="tower-marker__icon" stroke={2} aria-hidden="true" />
        <span className="tower-marker__text">
          {name}
          <span className="tower-marker__more">
            <span className="tower-marker__words">&nbsp;tower</span>
          </span>
          &nbsp;· {distance}
          <span className="tower-marker__more">
            <span className="tower-marker__words">&nbsp;from the chapel</span>
          </span>
        </span>
      </button>
      <span className="tower-marker__stem" aria-hidden="true" />
    </div>
  )
}
