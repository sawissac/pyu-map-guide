import { useFrame } from '@react-three/fiber'
import { useState } from 'react'
import { CAR_FAR_UP_TO, CAR_NEAR_UP_TO, type CarDetail } from '../lib/carModels'
import type { Culler } from '../lib/culling'

/**
 * Whether the picture is less than `upTo` world units high, so that small things are large enough in it to show their
 * detail. While the map loads they do, so that all of it is loaded.
 */
export function useClose(culler: Culler, upTo: number): boolean {
  const [close, setClose] = useState(true)
  useFrame(() => {
    // A little slack, so that it does not flip back and forth at the border.
    const next = culler.span < upTo * culler.finer * (close ? 1.05 : 1)
    if (next !== close) setClose(next)
  }, 0.6)
  return close
}

/** The model that cars are drawn with. */
export function useCarDetail(culler: Culler): CarDetail {
  const near = useClose(culler, CAR_NEAR_UP_TO)
  const far = useClose(culler, CAR_FAR_UP_TO)
  return near ? 'near' : far ? 'far' : 'speck'
}
