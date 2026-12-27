import * as THREE from 'three'

/*
 * The lens is sharp along a whole plane, so houses beside the picked one are as sharp as the house itself. The zone
 * keeps only the ground under the picked house sharp, and everything around it goes soft.
 */

/** A rectangle on the ground, in world x and z. */
export type Zone = {
  centre: THREE.Vector2
  /** Direction of one side. */
  axis: THREE.Vector2
  /** Half its size along that side, and across it. */
  half: THREE.Vector2
}

/** Smallest rectangle around the corners of a building. One of its sides runs along a wall. */
export function zoneAround(corners: THREE.Vector3[]): Zone {
  const points = corners.map(({ x, z }) => new THREE.Vector2(x, z))
  let best: Zone | null = null
  points.forEach((point, i) => {
    const axis = points[(i + 1) % points.length].clone().sub(point)
    if (axis.lengthSq() < 1e-6) return
    axis.normalize()
    const across = new THREE.Vector2(-axis.y, axis.x)
    const box = new THREE.Box2().setFromPoints(points.map((p) => new THREE.Vector2(p.dot(axis), p.dot(across))))
    const half = box.getSize(new THREE.Vector2()).multiplyScalar(0.5)
    if (best && half.x * half.y >= best.half.x * best.half.y) return
    const middle = box.getCenter(new THREE.Vector2())
    best = { centre: axis.clone().multiplyScalar(middle.x).addScaledVector(across, middle.y), axis, half }
  })
  return best ?? { centre: new THREE.Vector2(), axis: new THREE.Vector2(1, 0), half: new THREE.Vector2() }
}

/** Where the zone starts and stops letting go, from the middle of the picture (0) to its edge (1). */
const LET_GO = [0.8, 1]

const spot = new THREE.Vector3()
const offset = new THREE.Vector2()

/**
 * How much the zone counts, from 0 to 1. It holds however far the camera backs off, and lets go only as the house
 * leaves the picture, or the whole map would be soft. `focus` is the point the camera looks at.
 */
export function zoneHold(zone: Zone, camera: THREE.PerspectiveCamera, focus: THREE.Vector3) {
  // The part of the house nearest to the middle of the picture, so a long one counts while any of it is there.
  const { centre, axis, half } = zone
  offset.set(focus.x, focus.z).sub(centre)
  const along = THREE.MathUtils.clamp(offset.dot(axis), -half.x, half.x)
  const across = THREE.MathUtils.clamp(offset.y * axis.x - offset.x * axis.y, -half.y, half.y)
  spot.set(centre.x + axis.x * along - axis.y * across, focus.y, centre.y + axis.y * along + axis.x * across)
  camera.updateMatrixWorld()
  spot.applyMatrix4(camera.matrixWorldInverse)
  // Behind the camera.
  if (spot.z >= 0) return 0
  spot.applyMatrix4(camera.projectionMatrix)
  return 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(spot.x), Math.abs(spot.y)), LET_GO[0], LET_GO[1])
}

/** Picture heights up to which the lens blurs fully, and from which it does not blur at all, in world units. */
const NEAR = [60, 110]
/** The same for a picked house, as shares of the picture height of its close-up. A long house has a tall one. */
const NEAR_PICKED = [1.25, 2]

/**
 * How close the camera is, from 0 to 1. The blur of the lens is scaled by it, so a view from afar is sharp all over.
 * `span` is the height of the picture now, and `closeSpan` its height in the close-up of the picked house, if any.
 */
export function nearness(span: number, closeSpan = 0) {
  const full = Math.max(NEAR[0], closeSpan * NEAR_PICKED[0])
  const none = Math.max(NEAR[1], closeSpan * NEAR_PICKED[1])
  return 1 - THREE.MathUtils.smoothstep(span, full, none)
}
