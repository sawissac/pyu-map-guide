import { useEffect, useState } from 'react'
import { frameCount } from '../lib/frameCount'
import type { MapType } from './MapSwitch'
import './FpsCounter.css'

/** Time between two readings, in milliseconds. */
const SAMPLE = 1000
/** So few frames are only drawn while nothing moves. */
const RESTING = 1
/** The same for the zoom, which has to keep up with the hand. */
const ZOOM_SAMPLE = 100
/** And for the triangles. */
const LOAD_SAMPLE = 250

/** Such as 1.2M, as the last digits change all the time and say nothing. */
const short = new Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 })

/**
 * Frames drawn in the last second, and how far the map is zoomed. Says so when the map is resting, since next to nothing
 * is drawn then. The zoom is the height of the picture in world units, so it can be held against `GONE_AT` and the like.
 * With the polygons in view, also how many triangles are drawn, and in how many draw calls. On the 2D map, how many
 * shapes it is made of, and how many points those have.
 */
export function FpsCounter({ polygons }: { /** The map whose polygons show. */ polygons: MapType | null }) {
  const [fps, setFps] = useState<number | null>(null)
  const [zoom, setZoom] = useState(0)
  const [load, setLoad] = useState({ triangles: 0, draws: 0, shapes: 0, points: 0 })

  useEffect(() => {
    let from = performance.now()
    let drawn = frameCount.drawn
    const timer = setInterval(() => {
      const now = performance.now()
      setFps(Math.round(((frameCount.drawn - drawn) * 1000) / (now - from)))
      from = now
      drawn = frameCount.drawn
    }, SAMPLE)
    const zoomTimer = setInterval(() => setZoom(Math.round(frameCount.span)), ZOOM_SAMPLE)
    return () => {
      clearInterval(timer)
      clearInterval(zoomTimer)
    }
  }, [])

  useEffect(() => {
    if (!polygons) return
    const timer = setInterval(() => setLoad({ ...frameCount }), LOAD_SAMPLE)
    return () => clearInterval(timer)
  }, [polygons])

  return (
    <div className="fps-counter">
      <p className="fps-counter__reading" data-testid="fps-counter-message">
        {fps !== null && fps <= RESTING ? (
          'Resting'
        ) : (
          <>
            <span className="fps-counter__number">{fps ?? '–'}</span> FPS
          </>
        )}
      </p>
      <p className="fps-counter__reading" data-testid="fps-counter-zoom-message">
        Zoom <span className="fps-counter__number fps-counter__number--long">{zoom || '–'}</span>
      </p>
      {polygons === '3d' && (
        <>
          <p className="fps-counter__reading" data-testid="fps-counter-triangles-message">
            <span className="fps-counter__number fps-counter__number--long">{load.triangles ? short.format(load.triangles) : '–'}</span> tris
          </p>
          <p className="fps-counter__reading" data-testid="fps-counter-draws-message">
            <span className="fps-counter__number fps-counter__number--long">{load.draws || '–'}</span> draws
          </p>
        </>
      )}
      {polygons === '2d' && (
        <>
          <p className="fps-counter__reading" data-testid="fps-counter-shapes-message">
            <span className="fps-counter__number fps-counter__number--long">{load.shapes || '–'}</span> shapes
          </p>
          <p className="fps-counter__reading" data-testid="fps-counter-points-message">
            <span className="fps-counter__number fps-counter__number--long">{load.points ? short.format(load.points) : '–'}</span> points
          </p>
        </>
      )}
    </div>
  )
}
