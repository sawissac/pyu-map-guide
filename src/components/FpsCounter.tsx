import { useEffect, useState } from 'react'
import { frameCount } from '../lib/frameCount'
import './FpsCounter.css'

/** Time between two readings, in milliseconds. */
const SAMPLE = 1000
/** So few frames are only drawn while nothing moves. */
const RESTING = 1
/** The same for the zoom, which has to keep up with the hand. */
const ZOOM_SAMPLE = 100

/**
 * Frames drawn in the last second, and how far the map is zoomed. Says so when the map is resting, since next to nothing
 * is drawn then. The zoom is the height of the picture in world units, so it can be held against `GONE_AT` and the like.
 */
export function FpsCounter() {
  const [fps, setFps] = useState<number | null>(null)
  const [zoom, setZoom] = useState(0)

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
    </div>
  )
}
