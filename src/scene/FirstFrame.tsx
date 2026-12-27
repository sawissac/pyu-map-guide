import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'

/** The first frames build shaders and shadows. By this one the picture is complete. */
const SETTLED = 4

/** Tells when the set has been drawn, so the loading screen can lift. */
export function FirstFrame({ onReady }: { onReady: () => void }) {
  const drawn = useRef(0)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => invalidate(), [invalidate])

  useFrame(() => {
    if (drawn.current > SETTLED) return
    drawn.current += 1
    if (drawn.current > SETTLED) onReady()
    else invalidate()
  }, 3)

  return null
}
