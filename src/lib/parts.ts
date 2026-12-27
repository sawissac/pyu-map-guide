import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Point3 = [x: number, y: number, z: number]

/** Gives a stock geometry one flat colour, so many can share a mesh. */
export function tinted(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry
  const count = plain.getAttribute('position').count
  const c = new THREE.Color(color)
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3)
  plain.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  plain.deleteAttribute('uv')
  return plain
}

/** Round bar from one point to another. */
export function bar(from: Point3, to: Point3, radius: number, color: THREE.ColorRepresentation, sides = 6) {
  const a = new THREE.Vector3(...from)
  const b = new THREE.Vector3(...to)
  const along = b.clone().sub(a)
  const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), sides)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()))
  geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return tinted(geometry, color)
}

/** Upright block standing on `y`, turned about its middle. */
export function block(
  [x, y, z]: Point3,
  [w, h, d]: Point3,
  color: THREE.ColorRepresentation,
  turn = 0,
): THREE.BufferGeometry {
  return tinted(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y + h / 2, z), color)
}

export function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return geometry
}
