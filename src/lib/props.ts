import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { ROADS } from '../data/roads'
import { mulberry32, toWorld } from './space'

/** A lump of clay: a sphere pushed around by a few low-frequency waves. */
function lump(radius: number, detail: number, seed: number, wobble = 0.16): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(radius, detail)
  ico.deleteAttribute('uv')
  ico.deleteAttribute('normal')
  const geometry = mergeVertices(ico, 1e-3)
  const position = geometry.getAttribute('position')
  const v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i)
    const n = v.clone().normalize()
    const push =
      Math.sin(n.x * 3.1 + seed) * Math.cos(n.y * 2.7 - seed * 1.3) +
      0.6 * Math.sin(n.z * 4.3 + seed * 2.1 + n.x * 2)
    v.multiplyScalar(1 + push * wobble)
    position.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

function tint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const c = new THREE.Color(color)
  const count = geometry.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.deleteAttribute('uv')
  return geometry
}

export function createCloudGeometry(seed: number): THREE.BufferGeometry {
  const random = mulberry32(seed)
  const puffs: THREE.BufferGeometry[] = []
  const count = 6
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5
    const radius = 3.1 * (1 - Math.abs(t) * 1.05) + 0.9 + random() * 0.7
    puffs.push(
      lump(radius, 3, random() * 10, 0.09)
        .scale(1, 0.74, 0.9)
        .translate(t * 14, random() * 1.1, (random() - 0.5) * 2.6),
    )
  }
  return mergeGeometries(puffs)
}

export function createCarGeometry(): THREE.BufferGeometry {
  const body = tint(new THREE.BoxGeometry(1.5, 0.42, 0.74, 2, 2, 2).translate(0, 0.42, 0), '#ffffff')
  const cabin = tint(new THREE.BoxGeometry(0.86, 0.4, 0.64).translate(-0.18, 0.8, 0), '#e9e4da')
  const wheels = [-0.45, 0.45].flatMap((x) =>
    [-0.34, 0.34].map((z) =>
      tint(new THREE.CylinderGeometry(0.19, 0.19, 0.14, 10).rotateX(Math.PI / 2).translate(x, 0.2, z), '#22282b'),
    ),
  )
  return mergeGeometries([body, cabin, ...wheels])
}

/** Joined centrelines that cars drive back and forth on, in world units. */
export function createDriveRoutes(): THREE.CurvePath<THREE.Vector3>[] {
  const ids = [
    'loop-north',
    'loop-south',
    'avenue-west',
    'avenue-east',
    'west-gate',
    'west-row',
    'hwy-132-w',
    'hwy-132-w',
    'hwy-132-e',
    'hwy-132-e',
    'loop-west',
    'hall-loop',
  ]
  return ids.map((id) => {
    const road = ROADS.find((r) => r.id === id)
    if (!road) throw new Error(`No road called ${id}`)
    const path = new THREE.CurvePath<THREE.Vector3>()
    const points = road.points.map((p) => {
      const [x, z] = toWorld(p)
      return new THREE.Vector3(x, 0, z)
    })
    for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]))
    return path
  })
}
