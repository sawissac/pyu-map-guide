import type { RefObject } from 'react'
import { useMarkerNode, type MarkerNodes } from '../lib/markerNodes'
import './StopMarker.css'

type StopMarkerProps = {
  /** Name of the junction, such as A4. */
  id: string
  /** Place in the route, so the stops appear one after another as the line reaches them. */
  order: number
  nodes: RefObject<MarkerNodes>
}

/** Name of a junction the route passes. The route panel lists them too, so screen readers skip this one. */
export function StopMarker({ id, order, nodes }: StopMarkerProps) {
  const register = useMarkerNode(`stop-${id}`, nodes)
  return (
    <div ref={register} className="stop-marker" aria-hidden="true" data-testid={`stop-marker-item-${id}`}>
      <span className="stop-marker__tag" style={{ animationDelay: `${0.25 + order * 0.08}s` }}>
        {id}
      </span>
    </div>
  )
}
