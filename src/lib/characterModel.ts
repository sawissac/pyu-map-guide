import * as THREE from 'three'
import { BALL } from './character'

/* A clay football, about its own middle. Its patches are what show it to be round, and to be rolling. */

const LEATHER = new THREE.Color('#d6d2c6')
const PATCH = new THREE.Color('#232c36')
const SEAM = new THREE.Color('#6b6f72')
/** How near to the line between two patches a point counts as stitching. */
const STITCH = 0.008

export function createBall(): THREE.BufferGeometry {
  // A football has twelve dark patches, where the corners of an icosahedron are, and twenty light ones between them.
  const solid = new THREE.IcosahedronGeometry(1)
  const at = solid.getAttribute('position')
  const corners: THREE.Vector3[] = []
  const faces: THREE.Vector3[] = []
  for (let i = 0; i < at.count; i += 3) {
    const face = [0, 1, 2].map((n) => new THREE.Vector3().fromBufferAttribute(at, i + n))
    faces.push(face[0].clone().add(face[1]).add(face[2]).normalize())
    for (const corner of face) if (!corners.some((c) => c.distanceTo(corner) < 0.01)) corners.push(corner)
  }
  solid.dispose()
  // Leaning the middles of the light patches away a little keeps the dark ones small.
  const patches = [...corners.map((way) => ({ way, reach: 1, dark: true })), ...faces.map((way) => ({ way, reach: 1.012, dark: false }))]

  const ball = new THREE.IcosahedronGeometry(BALL, 24)
  const points = ball.getAttribute('position')
  const colors = new Float32Array(points.count * 3)
  const point = new THREE.Vector3()
  for (let i = 0; i < points.count; i++) {
    point.fromBufferAttribute(points, i).normalize()
    let first = -Infinity
    let second = -Infinity
    let dark = false
    for (const patch of patches) {
      const near = point.dot(patch.way) * patch.reach
      if (near > first) {
        second = first
        first = near
        dark = patch.dark
      } else if (near > second) {
        second = near
      }
    }
    const color = first - second < STITCH ? SEAM : dark ? PATCH : LEATHER
    color.toArray(colors, i * 3)
  }
  ball.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  ball.deleteAttribute('uv')
  return ball
}
