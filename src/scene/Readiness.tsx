import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MAX_FPS } from '../lib/frameRate'

/** Typefaces of the page and of the lettering on the set. */
const FONTS = ['400 16px "Mitr"', '500 16px "Anuphan Variable"']
/** Frames in a row that must come evenly, a little under a second of them. */
const STEADY_FRAMES = 24
/** Longest a frame may take meanwhile, in milliseconds. One missed tick of the screen passes, a stutter does not. */
const LONGEST_FRAME = 1900 / MAX_FPS
/** After this long, a slower device only has to keep its own pace. In milliseconds since the first frame. */
const OWN_PACE_AFTER = 4000
/** After this long the map shows in any case. */
const LONGEST_WAIT = 8000

type ReadinessProps = {
  /** The first picture is there, though the next ones may still stutter. */
  onDrawn: () => void
  onReady: () => void
}

/** Tells when everything is loaded and the set runs smoothly, so the loading screen can lift. */
export function Readiness({ onDrawn, onReady }: ReadinessProps) {
  const invalidate = useThree((state) => state.invalidate)
  const progress = useRef({ fonts: false, first: 0, last: 0, gaps: [] as number[], drawn: false, done: false })

  useEffect(() => {
    const loaded = () => {
      progress.current.fonts = true
    }
    // A typeface that fails has a stand-in, so that is no reason to wait.
    Promise.all(FONTS.map((font) => document.fonts.load(font)))
      .then(() => document.fonts.ready)
      .then(loaded, loaded)
    invalidate()
  }, [invalidate])

  useFrame(() => {
    const p = progress.current
    if (p.done) return
    const now = performance.now()
    if (p.first === 0) p.first = now
    else if (!p.drawn) {
      p.drawn = true
      onDrawn()
    }
    // The first frames build shaders, so they are long and start the count again.
    if (p.last > 0 && p.fonts) p.gaps = [...p.gaps, now - p.last].slice(-STEADY_FRAMES)
    p.last = now

    const waited = now - p.first
    const longest = Math.max(...p.gaps)
    const average = p.gaps.reduce((sum, gap) => sum + gap, 0) / p.gaps.length
    const steady =
      p.gaps.length === STEADY_FRAMES && (longest <= LONGEST_FRAME || (waited > OWN_PACE_AFTER && longest <= average * 1.6))
    if (steady || waited > LONGEST_WAIT) {
      p.done = true
      onReady()
    } else {
      invalidate()
    }
  }, 3)

  return null
}
