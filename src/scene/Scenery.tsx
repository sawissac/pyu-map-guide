import { useThree } from '@react-three/fiber'
import { useLayoutEffect, type ReactNode } from 'react'

/** Everything that stands or is painted on the board, all of which the flat map leaves out. */
export function Scenery({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)

  // Their shadows go and come back with them.
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [gl, hidden, invalidate])

  return <group visible={!hidden}>{children}</group>
}
