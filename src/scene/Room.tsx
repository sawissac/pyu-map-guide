import { useEffect, useMemo } from 'react'
import { createClayMaterial } from '../lib/clayMaterial'
import { createDeskBodyGeometry, createRoomGeometry } from '../lib/room'

/** The study at home around the desk, and the desk's drawers. */
export function Room() {
  const room = useMemo(() => createRoomGeometry(), [])
  const body = useMemo(() => createDeskBodyGeometry(), [])
  const paint = useMemo(() => createClayMaterial({ variant: 'room', vertexColors: true, roughness: 0.86, dent: 0 }), [])
  const wood = useMemo(() => createClayMaterial({ variant: 'wood', vertexColors: true, roughness: 0.8, dent: 0.16 }), [])

  useEffect(
    () => () => {
      for (const thing of [room, body, paint, wood]) thing.dispose()
    },
    [room, body, paint, wood],
  )

  return (
    <group>
      <mesh geometry={room} material={paint} />
      <mesh geometry={body} material={wood} />
    </group>
  )
}
