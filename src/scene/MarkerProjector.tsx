import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, type RefObject } from 'react'
import * as THREE from 'three'
import { placeMarkers, type MarkerTraits } from '../lib/markerLayout'
import type { MarkerNodes } from '../lib/markerNodes'

type MarkerProjectorProps = {
  nodes: RefObject<MarkerNodes>
  anchors: MarkerAnchor[]
}

/** What an HTML marker is tied to. */
export type MarkerAnchor = MarkerTraits & { at: THREE.Vector3 }

const point = new THREE.Vector3()

/** Keeps the HTML markers over their spots on the map while the camera moves. */
export function MarkerProjector({ nodes, anchors }: MarkerProjectorProps) {
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => invalidate(), [invalidate, anchors])

  useFrame(({ camera }) => {
    placeMarkers(nodes.current, anchors, size.width, ({ at }) => {
      point.copy(at).project(camera)
      return {
        x: (point.x * 0.5 + 0.5) * size.width,
        y: (-point.y * 0.5 + 0.5) * size.height,
        seen: Math.abs(point.x) < 1.1 && Math.abs(point.y) < 1.1 && point.z < 1,
      }
    })
  }, 2)

  return null
}
