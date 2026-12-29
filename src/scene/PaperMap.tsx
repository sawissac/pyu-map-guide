import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { useCampusData } from '../lib/campusData'
import { createPaperMap } from '../lib/paperMap'
import { WORLD_D, WORLD_W } from '../lib/space'
import type { Theme } from '../lib/theme'

/** The sheet lies just clear of the slab under it. */
const LIFT = 0.02

/** The flat map, laid on the board in place of the model. No light or shadow falls on it. */
export function PaperMap({ theme }: { theme: Theme }) {
  const invalidate = useThree((state) => state.invalidate)
  const { landmarks } = useCampusData()
  const map = useMemo(() => createPaperMap(theme, landmarks), [theme, landmarks])

  useEffect(() => {
    invalidate()
    return () => map.dispose()
  }, [map, invalidate])

  return (
    <mesh rotation-x={-Math.PI / 2} position-y={LIFT}>
      <planeGeometry args={[WORLD_W, WORLD_D]} />
      <meshBasicMaterial map={map} alphaTest={0.5} />
    </mesh>
  )
}
