import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, type RefObject } from 'react'
import * as THREE from 'three'
import { placeMarkers, placeNames, type MarkerTraits } from '../lib/markerLayout'
import type { MarkerNodes } from '../lib/markerNodes'
import type { View } from './view'

/** Height of what is marked on the flat map, where no roof carries it. */
const ON_PAPER = 0.8
/** The names show from when the map is about flat, and go as it stops being so. */
const NAMED_FROM = 0.9

type MarkerProjectorProps = {
  view: View
  nodes: RefObject<MarkerNodes>
  anchors: MarkerAnchor[]
  /** The names over the flat map, those that matter most first. */
  names: NameAnchor[]
}

/** Where the name `of` a building belongs. */
export type NameAnchor = { id: string; of: string; at: THREE.Vector3 }

/** What an HTML marker is tied to. */
export type MarkerAnchor = MarkerTraits & { at: THREE.Vector3 }

const point = new THREE.Vector3()

/** Keeps the HTML markers over their spots on the map while the camera moves. */
export function MarkerProjector({ view, nodes, anchors, names }: MarkerProjectorProps) {
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => invalidate(), [invalidate, anchors, names])

  useFrame(({ camera }) => {
    const screenOf = ({ at }: { at: THREE.Vector3 }) => {
      point.copy(at)
      // They come down with the roofs as the map turns flat.
      point.y = THREE.MathUtils.lerp(at.y, ON_PAPER, view.flatness)
      point.project(camera)
      return {
        x: (point.x * 0.5 + 0.5) * size.width,
        y: (-point.y * 0.5 + 0.5) * size.height,
        seen: Math.abs(point.x) < 1.1 && Math.abs(point.y) < 1.1 && point.z < 1,
      }
    }
    const taken = placeMarkers(nodes.current, anchors, size.width, screenOf)
    placeNames(nodes.current, names, taken, size.width, view.flatness > NAMED_FROM, screenOf)
  }, 2)

  return null
}
