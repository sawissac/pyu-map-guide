import type { MapPoint } from './types'

/** The outline of both wings of the Vivorn Building, from the road end of the long one, clockwise on the map. */
export const VIVORN_OUTLINE: MapPoint[] = [[-161, -19], [-3, -19], [66, 50], [39, 77], [-19, 19], [-161, 19]]

/** The eight corners of the round hall behind its bend. */
export const VIVORN_HALL_OUTLINE: MapPoint[] = Array.from({ length: 8 }, (_, i) => {
  const angle = ((i + 0.5) / 8) * Math.PI * 2
  return [Math.round(Math.cos(angle) * 23), Math.round(Math.sin(angle) * 23)]
})
