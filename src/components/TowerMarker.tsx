import { IconAntenna } from '@tabler/icons-react'
import type { RefObject } from 'react'
import { useMarkerNode, type MarkerNodes } from '../lib/markerNodes'
import './TowerMarker.css'

type TowerMarkerProps = {
  id: string
  name: string
  /** How far off the real tower is. */
  distance: string
  /** MarkerProjector moves the registered nodes to stay over their masts. */
  nodes: RefObject<MarkerNodes>
}

/** A tag over a mast, saying what it is and how far away it really stands. */
export function TowerMarker({ id, name, distance, nodes }: TowerMarkerProps) {
  const register = useMarkerNode(`tower-${id}`, nodes)

  return (
    <div ref={register} className="tower-marker">
      <span className="tower-marker__tag" data-testid={`tower-marker-item-${id}`}>
        <IconAntenna className="tower-marker__icon" stroke={2} aria-hidden="true" />
        {name} · {distance}
      </span>
      <span className="tower-marker__stem" aria-hidden="true" />
    </div>
  )
}
