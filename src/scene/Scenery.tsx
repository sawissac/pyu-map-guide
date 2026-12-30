import { useFrame, useThree } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import type { View } from './view'

/** How far everything sinks towards the ground while the drawing covers it, as a share of its height. */
const SINK = 0.8

/** Everything that stands or is painted on the board. It sinks as the flat map covers it, and rises again after it. */
export function Scenery({ view, children }: { view: View; children: ReactNode }) {
  const gl = useThree((state) => state.gl)
  const group = useRef<Group>(null)

  useFrame(() => {
    const all = group.current
    if (!all) return
    all.scale.y = 1 - SINK * view.flatness
    const visible = view.flatness < 1
    if (all.visible === visible) return
    all.visible = visible
    // Their shadows go and come back with them.
    gl.shadowMap.needsUpdate = true
  }, -1)

  return <group ref={group}>{children}</group>
}
