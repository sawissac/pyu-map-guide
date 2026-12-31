import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clayUniforms } from '../lib/clayMaterial'
import type { Culler } from '../lib/culling'
import { PIECES, createPartyMaterials, pieceShape } from '../lib/partyKit'
import type { PartyCopies } from '../lib/partyPlan'
import { CulledInstances } from './CulledInstances'

/** Height of the picture, in world units, from which the smallest pieces would be less than a dot and are left out. */
export const FINE_UP_TO = 150

/** Everything that stands about at some parties. Each kind of piece is one draw call, however many parties there are. */
export function PartyPieces({ copies, culler }: { copies: PartyCopies; culler: Culler }) {
  const invalidate = useThree((state) => state.invalidate)
  const gl = useThree((state) => state.gl)
  const fine = useRef<THREE.Group>(null)
  const materials = useMemo(() => createPartyMaterials(), [])
  useEffect(() => () => materials.dispose(), [materials])

  useEffect(() => {
    // Shadows are not drawn again by themselves while the map stands still.
    const redraw = () => {
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    redraw()
    return redraw
  }, [copies, gl, invalidate])

  useFrame(() => {
    materials.shine(clayUniforms.uNight.value)
    if (!fine.current) return
    const visible = culler.span < FINE_UP_TO
    if (fine.current.visible === visible) return
    fine.current.visible = visible
    gl.shadowMap.needsUpdate = true
  }, 0.6)

  const pieces = [...copies].map(([id, instances]) => {
    const piece = PIECES[id]
    return {
      small: piece.fine ?? false,
      node: (
        <CulledInstances
          // Its room is set aside once, so another number of them is another mesh.
          key={`${id} ${instances.length}`}
          culler={culler}
          geometry={pieceShape(id)}
          material={materials.of(piece)}
          instances={instances}
          height={Math.max(...instances.map(({ matrix }) => matrix.elements[13])) + 2}
          casts={!piece.glows && id !== 'cord' && id !== 'flag'}
        />
      ),
    }
  })
  return (
    <>
      {pieces.filter(({ small }) => !small).map(({ node }) => node)}
      <group ref={fine}>{pieces.filter(({ small }) => small).map(({ node }) => node)}</group>
    </>
  )
}
