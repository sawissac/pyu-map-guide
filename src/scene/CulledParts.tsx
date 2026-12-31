import { useLayoutEffect, useRef } from 'react'
import type * as THREE from 'three'
import { drawOrder, type Culler, type Parts } from '../lib/culling'

type CulledPartsProps = {
  culler: Culler
  parts: Parts
  material: THREE.Material
  /** Height of the tallest thing in the mesh, in world units. */
  height: number
}

/** One mesh made of several things, of which only those in view are drawn. */
export function CulledParts({ culler, parts, material, height }: CulledPartsProps) {
  const mesh = useRef<THREE.Mesh>(null)

  useLayoutEffect(() => {
    const target = mesh.current
    const { geometry, ranges } = parts
    const index = geometry.index
    if (!target || !index) return
    let inPicture = 0
    let inShadow = 0
    target.onBeforeRender = () => geometry.setDrawRange(0, inPicture)
    target.onBeforeShadow = () => geometry.setDrawRange(0, inShadow)
    return culler.add({
      boxes: ranges.map(({ box }) => box),
      height,
      trims: ranges.some(({ kept }) => kept),
      show: (seen, casting) => {
        const sorted = drawOrder(seen, casting)
        inPicture = inShadow = 0
        sorted.order.forEach((part, place) => {
          const { start, count: all, order, kept } = ranges[part]
          const count = kept?.[culler.trim] ?? all
          for (let i = 0; i < count; i++) index.array[inShadow + i] = start + (order ? order[i] : i)
          inShadow += count
          if (place < sorted.inPicture) inPicture = inShadow
        })
        // Only what is drawn goes to the graphics card.
        index.clearUpdateRanges()
        index.addUpdateRange(0, inShadow)
        index.needsUpdate = true
        target.visible = inShadow > 0
      },
    })
  }, [culler, height, parts])

  return <mesh ref={mesh} geometry={parts.geometry} material={material} castShadow receiveShadow frustumCulled={false} />
}
