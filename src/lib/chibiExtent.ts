import * as THREE from 'three'
import type { ChibiMove } from './chibiLooks'
import type { ChibiModel } from './chibiModel'

/** Moments of a move that are measured. It goes little further between them. */
const LOOKS_AT = 4

/** What is no higher than this touches the ground, in units of the model: soles, or a seat. */
const TOUCH = 0.6

/** The room that one takes, and where that touches the ground. In the units it was modelled in, facing south. */
export type Extent = { box: THREE.Box3; touch: THREE.Box3 }

const known = new WeakMap<ChibiModel, Map<string, Extent>>()

/** The room that one takes in a move. Measured off its simplest shape. */
export function extentOf(model: ChibiModel, hair: number, move: ChibiMove): Extent {
  let moves = known.get(model)
  if (!moves) known.set(model, (moves = new Map()))
  const key = `${hair} ${move}`
  const before = moves.get(key)
  if (before) return before

  const shape = model.shapes.far[hair]
  const { position, aJoints: joints, aWeights: weights } = shape.attributes
  const { data, width } = model.bones.image as { data: Uint16Array; width: number }
  const { start, frames } = model.moves[move]
  const half = THREE.DataUtils.fromHalfFloat
  const extent = { box: new THREE.Box3(), touch: new THREE.Box3() }
  const at = new THREE.Vector3()
  for (const point of new Set(shape.index?.array)) {
    const from = [position.getX(point) * model.unit, position.getY(point) * model.unit, position.getZ(point) * model.unit, 1]
    for (let look = 0; look < LOOKS_AT; look++) {
      const column = start + Math.floor((look / LOOKS_AT) * frames)
      const to = [0, 0, 0]
      for (let k = 0; k < 4; k++) {
        const much = weights.getComponent(point, k)
        if (!much) continue
        for (let axis = 0; axis < 3; axis++) {
          const cell = ((joints.getComponent(point, k) * 3 + axis) * width + column) * 4
          for (let i = 0; i < 4; i++) to[axis] += half(data[cell + i]) * from[i] * much
        }
      }
      extent.box.expandByPoint(at.set(to[0], to[1], to[2]))
      if (at.y < TOUCH) extent.touch.expandByPoint(at)
    }
  }
  moves.set(key, extent)
  return extent
}
