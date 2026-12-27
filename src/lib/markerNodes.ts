import { useCallback, type RefObject } from 'react'

/** HTML markers by id, for MarkerProjector to move. */
export type MarkerNodes = Map<string, HTMLElement>

/** Keeps a node in the map MarkerProjector reads, for as long as it is on the page. */
export function useMarkerNode(id: string, nodes: RefObject<MarkerNodes>) {
  return useCallback(
    (node: HTMLElement | null) => {
      if (!node) return
      const map = nodes.current
      map.set(id, node)
      return () => {
        map.delete(id)
      }
    },
    [id, nodes],
  )
}
