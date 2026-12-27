import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, type RefObject } from 'react'
import * as THREE from 'three'
import type { MarkerNodes } from '../lib/markerNodes'

type MarkerProjectorProps = {
  nodes: RefObject<MarkerNodes>
  anchors: MarkerAnchor[]
}

/** What an HTML marker is tied to. */
export type MarkerAnchor = {
  id: string
  at: THREE.Vector3
  /** Hangs above its spot, as a building's tag does, rather than lying on it. */
  raised?: boolean
  /** What it does when it would lie on an earlier marker: go away, or shrink to a dot. Others always stay. */
  crowded?: 'hide' | 'dot'
}

/** Half the width of a small marker, and the height one needs to itself, in pixels. */
const HALF = 17
const CLEAR_Y = 21
/** Height of a building's tag above the spot it marks. */
const TAG_RISE = 25
/** Gap between an open label and the edge of the stage. */
const EDGE = 8

const point = new THREE.Vector3()

/** Keeps the HTML markers over their spots on the map while the camera moves. */
export function MarkerProjector({ nodes, anchors }: MarkerProjectorProps) {
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => invalidate(), [invalidate, anchors])

  useFrame(({ camera }) => {
    // All reading of the layout comes first, so the browser only has to work it out once.
    const halves = new Map<string, number>()
    for (const { id } of anchors) {
      const node = nodes.current.get(id)
      const tag = node?.firstElementChild
      if (tag instanceof HTMLElement && node?.classList.contains('building-marker--open')) halves.set(id, tag.offsetWidth / 2)
    }
    const placed: { x: number; y: number; half: number }[] = []
    for (const { id, at, raised, crowded } of anchors) {
      const node = nodes.current.get(id)
      if (!node) continue
      point.copy(at).project(camera)
      let seen = Math.abs(point.x) < 1.1 && Math.abs(point.y) < 1.1 && point.z < 1
      const x = (point.x * 0.5 + 0.5) * size.width
      const y = (-point.y * 0.5 + 0.5) * size.height
      const middle = raised ? y - TAG_RISE : y
      if (seen && !crowded) placed.push({ x, y: middle, half: halves.get(id) ?? HALF })
      if (seen && crowded) {
        const covered = placed.some((p) => Math.abs(p.x - x) < p.half + HALF && Math.abs(p.y - middle) < CLEAR_Y)
        if (!covered) placed.push({ x, y: middle, half: HALF })
        if (crowded === 'hide') seen = !covered
        else node.classList.toggle('point-marker--crowded', covered)
      }
      node.style.visibility = seen ? 'visible' : 'hidden'
      const half = halves.get(id)
      if (half !== undefined) {
        // The label slides along its stem to stay on the stage.
        const room = Math.max(0, size.width - 2 * EDGE - 2 * half)
        const left = THREE.MathUtils.clamp(x - half, EDGE, EDGE + room)
        const shift = THREE.MathUtils.clamp(left - (x - half), 12 - half, half - 12)
        node.style.setProperty('--label-shift', `${shift.toFixed(1)}px`)
      } else {
        // Without its label, a marker belongs right over its stem.
        node.style.removeProperty('--label-shift')
      }
      node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
  }, 2)

  return null
}
