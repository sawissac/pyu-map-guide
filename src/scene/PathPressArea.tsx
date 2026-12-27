import type { ThreeEvent } from '@react-three/fiber'
import { useEffect } from 'react'
import { junctionNear } from '../lib/routes'
import { DRAG_LIMIT, WORLD_D, WORLD_W, toMap } from '../lib/space'

type PathPressAreaProps = {
  /** Gets the junction nearest to the press. */
  onPress: (id: string) => void
  onHover: (id: string | null) => void
}

const under = ({ point }: ThreeEvent<PointerEvent | MouseEvent>) => junctionNear(toMap(point.x, point.z))

/** Lies over the ground while an end of the route is being chosen, so that any path can be pressed. Never drawn. */
export function PathPressArea({ onPress, onHover }: PathPressAreaProps) {
  // It can go while the pointer is still on it, and then no event says so.
  useEffect(() => () => onHover(null), [onHover])

  return (
    <mesh
      visible={false}
      rotation-x={-Math.PI / 2}
      onClick={(event) => {
        const id = under(event)
        if (id && event.delta <= DRAG_LIMIT) onPress(id)
      }}
      onPointerMove={(event) => onHover(under(event))}
      onPointerOut={() => onHover(null)}
    >
      <planeGeometry args={[WORLD_W, WORLD_D]} />
    </mesh>
  )
}
