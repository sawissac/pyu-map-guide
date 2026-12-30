import type * as THREE from 'three'
import { DRAG_LIMIT } from '../lib/space'

type PressAreaProps = {
  id: string
  geometry: THREE.BufferGeometry
  material: THREE.Material
  onPress: (id: string) => void
  /** What the pointer is over, or null once it leaves. */
  onHover: (id: string | null) => void
}

/** A shape that is never drawn, and answers the pointer for what stands inside it. */
export function PressArea({ id, geometry, material, onPress, onHover }: PressAreaProps) {
  return (
    <mesh
      visible={false}
      geometry={geometry}
      material={material}
      onClick={(event) => {
        event.stopPropagation()
        if (event.delta <= DRAG_LIMIT) onPress(id)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        onHover(id)
      }}
      // Keeps what is behind it from answering too.
      onPointerMove={(event) => event.stopPropagation()}
      onPointerOut={() => onHover(null)}
    />
  )
}
