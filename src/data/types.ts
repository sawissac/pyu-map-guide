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
}

export type Waterway = {
  id: string
  width: number
  points: MapPoint[]
}
