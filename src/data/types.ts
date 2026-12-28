export type MapPoint = [x: number, y: number]

export type Building = {
  id: string
  tone: 'stone' | 'cream'
  height: number
  roof: 'flat' | 'hip' | 'tiered'
  /** The outline is drawn by hand and modelled exactly as it is. Traced ones are straightened first. */
  drawn?: boolean
  points: MapPoint[]
}

export type RoadKind = 'main' | 'highway' | 'service' | 'path'

export type Road = {
  id: string
  kind: RoadKind
  width: number
  points: MapPoint[]
  /** Added after the junctions got their names. Its own come last, so that the others keep theirs. */
  late?: boolean
}

export type Waterway = {
  id: string
  width: number
  points: MapPoint[]
}

/** A building that is modelled after photographs. All in line with its walls, in reference pixels from `centre`. */
export type Plot = {
  footprint: string
  centre: MapPoint
  /** Direction of the walls, in degrees clockwise from east. */
  turn: number
  /** As `square` in outlines.ts takes them. */
  walls: number[]
  /** Where people go in: the middle of the doorstep, and the way out of it. */
  doors: { at: MapPoint; out: MapPoint }[]
  /** Paving, steps and signs before the walls, where nothing may grow. Each is two opposite corners. */
  clear?: [x0: number, y0: number, x1: number, y1: number][]
}
