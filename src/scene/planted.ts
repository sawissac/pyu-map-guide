import * as THREE from 'three'
import { onAddedPlot, type AddedPlot } from '../lib/addedPlots'
import type { Spot } from '../lib/planting'
import { toMap } from '../lib/space'
import type { Instance } from './CulledInstances'

const COOL = new THREE.Color(0.9, 0.97, 0.95)
const WARM = new THREE.Color(1.1, 1.05, 0.94)

/** Leaves out what would stand in a small building that was added, or within `room` around it, in reference pixels. */
export const clearOf = (plots: AddedPlot[], room: number) => (spot: { x: number; z: number }) => !plots.some((plot) => onAddedPlot(plot, toMap(spot.x, spot.z), room))

/** The copies of each kind of model, standing where they were planted. */
export function groupByKind<Kind>(spots: Spot<Kind>[]): [Kind, Instance[]][] {
  const kinds = new Map<Kind, Instance[]>()
  const dummy = new THREE.Object3D()
  for (const spot of spots) {
    dummy.position.set(spot.x, -0.02, spot.z)
    dummy.rotation.set(0, spot.turn, 0)
    dummy.scale.setScalar(spot.scale)
    dummy.updateMatrix()
    const copies = kinds.get(spot.kind) ?? []
    // The models have their own colours. This only keeps two side by side from looking the same.
    copies.push({ matrix: dummy.matrix.clone(), color: COOL.clone().lerp(WARM, spot.shade) })
    kinds.set(spot.kind, copies)
  }
  return [...kinds]
}
