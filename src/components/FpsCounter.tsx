import { useEffect, useState } from 'react'
import { frameCount } from '../lib/frameCount'
import './FpsCounter.css'

/** Time between two readings, in milliseconds. */
const SAMPLE = 1000

/** Frames drawn in the last second. Says so when the map is resting, since nothing is drawn then. */
export function FpsCounter() {
  const [fps, setFps] = useState<number | null>(null)

  useEffect(() => {
    let from = performance.now()
    let drawn = frameCount.drawn
    const timer = setInterval(() => {
      const now = performance.now()
      setFps(Math.round(((frameCount.drawn - drawn) * 1000) / (now - from)))
      from = now
      drawn = frameCount.drawn
    }, SAMPLE)
    return () => clearInterval(timer)
  }, [])

  return (
    <p className="fps-counter" data-testid="fps-counter-message">
      {fps === 0 ? (
        'Resting'
      ) : (
        <>
          <span className="fps-counter__number">{fps ?? '–'}</span> FPS
        </>
      )}
    </p>
  )
}
