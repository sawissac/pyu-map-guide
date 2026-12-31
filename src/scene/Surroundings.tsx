import { useFrame, useThree } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import { boardFills } from '../lib/boardView'

type SurroundingsProps = {
  /** Whether the loading screen has lifted. Until then everything is drawn, so that all of it is loaded. */
  revealed: boolean
  children: ReactNode
}

/** The desk, the room and the country outside. None of it is drawn while the board fills the whole picture. */
export function Surroundings({ revealed, children }: SurroundingsProps) {
  const gl = useThree((state) => state.gl)
  const group = useRef<Group>(null)

  // Once the camera has moved.
  useFrame(({ camera }) => {
    if (!group.current) return
    const visible = !revealed || !boardFills(camera)
    if (group.current.visible === visible) return
    group.current.visible = visible
    // What lies on the desk gets its shadows back at once.
    if (visible) gl.shadowMap.needsUpdate = true
  }, 0.6)

  return <group ref={group}>{children}</group>
}
