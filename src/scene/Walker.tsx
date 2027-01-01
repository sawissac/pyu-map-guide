import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import type * as THREE from 'three'
import type { ChibiWho } from '../lib/chibiLooks'
import type { ChibiModels } from '../lib/chibiModel'
import { ChibiTroupe } from '../lib/chibiTroupe'
import { sightOf } from '../lib/culling'
import { createWalker, moveWalker } from '../lib/walker'
import { FishingRod } from './FishingRod'

/** They are drawn as if this many times as large, since everybody looks at them. */
const KEEN = 3
/** Longest that they move on at once, in seconds. */
const LONGEST = 0.1

/** The boy or the girl people walk around as. `Character` moves them, and this draws them there. */
export function Walker({ who, models }: { who: ChibiWho; models: ChibiModels }) {
  const invalidate = useThree((state) => state.invalidate)
  const walker = useMemo(() => createWalker(who), [who])
  const troupe = useMemo(() => new ChibiTroupe(models, [walker.figure.look]), [models, walker])

  useEffect(() => {
    invalidate()
    return () => troupe.dispose()
  }, [invalidate, troupe])

  // After the camera has moved.
  useFrame(({ camera, size }, delta) => {
    if (moveWalker(walker, Math.min(delta, LONGEST), models)) invalidate()
    troupe.show([walker.figure], camera as THREE.PerspectiveCamera, size.height * KEEN, sightOf(camera))
  }, 0.6)

  return (
    <>
      <primitive object={troupe.group} />
      <FishingRod />
    </>
  )
}
