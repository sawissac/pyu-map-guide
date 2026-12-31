import * as THREE from 'three'
import { WORLD_D, WORLD_W } from './space'

const ray = new THREE.Raycaster()
const top = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const corner = new THREE.Vector2()
const spot = new THREE.Vector3()
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

/** Where the corners of the picture fall on the level of the board, in world units. Null if one of them is over the horizon. */
export function cornersOnBoard(camera: THREE.Camera): [x: number, z: number][] | null {
  camera.updateMatrixWorld()
  const spots: [number, number][] = []
  for (const [x, y] of CORNERS) {
    ray.setFromCamera(corner.set(x, y), camera)
    if (!ray.ray.intersectPlane(top, spot)) return null
    spots.push([spot.x, spot.z])
  }
  return spots
}

/** Room for the round corners of the board, in world units. */
const ROUND = 5

/** Whether the picture shows the board and nothing beside it. */
export function boardFills(camera: THREE.Camera): boolean {
  return cornersOnBoard(camera)?.every(([x, z]) => Math.abs(x) < WORLD_W / 2 - ROUND && Math.abs(z) < WORLD_D / 2 - ROUND) ?? false
}
