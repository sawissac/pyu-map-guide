import type { RefObject } from 'react'
import { useMarkerNode, type MarkerNodes } from '../lib/markerNodes'
import './PointMarker.css'

type PointMarkerProps = {
  /** Name of the junction, such as A4. */
  id: string
  /** Chosen as an end of the route. */
  active: boolean
  /** Under the pointer, here or on the path beside it. */
  hovered: boolean
  onPick: (id: string) => void
  onHover: (id: string | null) => void
  /** MarkerProjector moves the registered nodes, and shrinks the ones without room to a dot. */
  nodes: RefObject<MarkerNodes>
}

/** Junction to start from or go to. The route panel lists them all too, so the Tab key passes these by. */
export function PointMarker({ id, active, hovered, onPick, onHover, nodes }: PointMarkerProps) {
  const register = useMarkerNode(id, nodes)
  const className = ['point-marker', active && 'point-marker--active', hovered && 'point-marker--hovered'].filter(Boolean).join(' ')
  return (
    <div ref={register} className={className}>
      <button
        type="button"
        className="point-marker__button"
        tabIndex={-1}
        aria-label={`Point ${id}`}
        aria-pressed={active}
        data-testid={`point-marker-item-${id}`}
        onClick={() => onPick(id)}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') onHover(id)
        }}
        onPointerLeave={() => onHover(null)}
      >
        <span className="point-marker__tag">{id}</span>
      </button>
    </div>
  )
}
