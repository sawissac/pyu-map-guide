import { memo } from 'react'
import { CAR_PARKS, COURTS, LANDMARKS, PONDS, TRACK } from '../data/campus'
import { ROADS, WATERWAYS } from '../data/roads'
import type { MapPoint, Road } from '../data/types'
import { BUILDINGS } from '../lib/plainBuildings'
import { mapOutline, smoothLoop } from '../lib/space'

const listed = (points: MapPoint[]) => points.map((p) => p.join(',')).join(' ')

/** Footprint of every landmark's wings, to its colour. */
const ROOF_COLOURS = new Map(LANDMARKS.flatMap((l) => l.footprints.map((id) => [id, l.roofColor] as const)))
const STREETS = ROADS.filter((road) => road.kind !== 'path')
  // The highway lies over the roads that meet it.
  .sort((a, b) => Number(a.kind === 'highway') - Number(b.kind === 'highway'))
const PATHS = ROADS.filter((road) => road.kind === 'path')

const strip = (block: string, road: Road) => (road.kind === 'highway' ? `${block} ${block}--highway` : block)

/** Everything on the flat map that never changes, drawn in reference pixels. */
export const FlatMapGround = memo(function FlatMapGround() {
  const { centre, halfWidth, halfStraight, laneBand } = TRACK
  const oval = (inset: number) => ({
    x: centre[0] - halfWidth + inset,
    y: centre[1] - halfStraight - halfWidth + inset,
    width: (halfWidth - inset) * 2,
    height: (halfStraight + halfWidth - inset) * 2,
    rx: halfWidth - inset,
  })
  return (
    <>
      <polygon className="flat-map__land" points={listed(mapOutline())} />
      {CAR_PARKS.map((lot) => (
        <polygon key={lot.id} className="flat-map__paved" points={listed(lot.points)} />
      ))}
      <rect className="flat-map__track" {...oval(0)} />
      <rect className="flat-map__green" {...oval(laneBand)} />
      {COURTS.map(({ id, corner, size }) => (
        <rect key={id} className="flat-map__track" x={corner[0]} y={corner[1]} width={size[0]} height={size[1]} />
      ))}
      {WATERWAYS.map((water) => (
        <polyline key={water.id} className="flat-map__stream" points={listed(water.points)} strokeWidth={water.width} />
      ))}
      {PONDS.map((pond) => (
        <polygon key={pond.id} className="flat-map__water" points={listed(smoothLoop(pond.points))} />
      ))}
      {/* All the edges first, so that roads run into each other where they meet. */}
      {STREETS.map((road) => (
        <polyline key={road.id} className={strip('flat-map__road-edge', road)} points={listed(road.points)} strokeWidth={road.width + 4} />
      ))}
      {STREETS.map((road) => (
        <polyline key={road.id} className={strip('flat-map__road', road)} points={listed(road.points)} strokeWidth={road.width} />
      ))}
      {PATHS.map((road) => (
        <polyline key={road.id} className="flat-map__path" points={listed(road.points)} strokeWidth={road.width} />
      ))}
      {BUILDINGS.map((building) => {
        const colour = ROOF_COLOURS.get(building.id)
        return (
          <polygon
            key={building.id}
            className={colour ? 'flat-map__building flat-map__building--place' : 'flat-map__building'}
            style={colour ? { fill: colour } : undefined}
            points={listed(building.points)}
          />
        )
      })}
    </>
  )
})
