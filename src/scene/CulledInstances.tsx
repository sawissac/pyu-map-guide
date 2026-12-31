import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { drawOrder, type Culler } from '../lib/culling'

export type Instance = { matrix: THREE.Matrix4; color: THREE.Color }

type CulledInstancesProps = {
  culler: Culler
  geometry: THREE.BufferGeometry
  material: THREE.Material
  instances: Instance[]
  /** Height of the tallest one, in world units. */
  height: number
  /** Whether they cast shadows. Not worth it for the thinnest. */
  casts?: boolean
}

/** Many copies of one shape, of which only those in view are drawn. */
export function CulledInstances({ culler, geometry, material, instances, height, casts = true }: CulledInstancesProps) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const boxes = useMemo(() => {
    geometry.computeBoundingBox()
    return instances.map(({ matrix }) => (geometry.boundingBox as THREE.Box3).clone().applyMatrix4(matrix))
  }, [geometry, instances])

  useLayoutEffect(() => {
    const target = mesh.current
    if (!target) return
    let inPicture = 0
    let inShadow = 0
    target.onBeforeRender = () => {
      target.count = inPicture
    }
    target.onBeforeShadow = () => {
      target.count = inShadow
    }
    return culler.add({
      boxes,
      height,
      show: (seen, casting) => {
        const sorted = drawOrder(seen, casting)
        sorted.order.forEach((instance, place) => {
          target.setMatrixAt(place, instances[instance].matrix)
          target.setColorAt(place, instances[instance].color)
        })
        inPicture = sorted.inPicture
        inShadow = sorted.order.length
        target.visible = inShadow > 0
        // Only what is drawn goes to the graphics card.
        for (const [attribute, each] of [[target.instanceMatrix, 16], [target.instanceColor, 3]] as const) {
          if (!attribute) continue
          attribute.clearUpdateRanges()
          attribute.addUpdateRange(0, inShadow * each)
          attribute.needsUpdate = true
        }
      },
    })
  }, [boxes, culler, height, instances])

  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, instances.length]}
      geometry={geometry}
      material={material}
      castShadow={casts}
      receiveShadow
      frustumCulled={false}
    />
  )
}
