import type { RefObject } from 'react'
import { useMarkerNode, type MarkerNodes } from '../lib/markerNodes'
import './MapName.css'

type MapNameProps = {
  /** The building's. */
  id: string
  name: string
  nodes: RefObject<MarkerNodes>
}

/** Name of a building on the flat map. Its marker says the same, so screen readers skip this one. */
export function MapName({ id, name, nodes }: MapNameProps) {
  const register = useMarkerNode(`name-${id}`, nodes)
  return (
    <span ref={register} className="map-name" aria-hidden="true" data-testid={`map-name-item-${id}`}>
      {name}
    </span>
  )
}
