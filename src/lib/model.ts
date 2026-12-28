import * as THREE from 'three'
import { SURFACE } from './roofGeometry'

/* What the buildings with a model of their own are put together from: flat faces, beams and slabs. In world units. */

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export const UP = V(0, 1, 0)

/** Collects flat faces of one building, turned about a point of it. */
export class Model {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly wall: number[] = []
  private readonly turn = new THREE.Matrix4()
  private readonly id: number
  /** Ground under the small gables that stand up from the roofs, as outlines in the model's own x and z. */
  readonly raised: [number, number][][] = []

  constructor(id: number) {
    this.id = id
  }

  /** Turns everything that follows, in degrees clockwise from east. */
  face(degrees: number) {
    this.turn.makeRotationY(-THREE.MathUtils.degToRad(degrees))
  }

  /** The surface of tiles that run down along a direction of the building, for `flat`. */
  tiles(x: number, z: number): [number, number, number] {
    const down = V(x, 0, z).transformDirection(this.turn)
    return [SURFACE.tiles, down.x, down.z]
  }

  /** A flat convex face, seen from the side that `out` points to. */
  flat(corners: THREE.Vector3[], out: THREE.Vector3, color: THREE.Color, surface: [number, number, number] = [SURFACE.plain, 0, 0]) {
    const normal = V(0, 0, 0)
    // Newell's method, which also copes with corners that lie on top of each other.
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length]
      normal.add(V((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    })
    normal.normalize()
    const ordered = normal.dot(out) < 0 ? [...corners].reverse() : corners
    if (normal.dot(out) < 0) normal.negate()
    normal.transformDirection(this.turn)
    const placed = ordered.map((p) => p.clone().applyMatrix4(this.turn))
    for (let i = 1; i < placed.length - 1; i++) {
      for (const p of [placed[0], placed[i], placed[i + 1]]) {
        this.position.push(p.x, p.y, p.z)
        this.normal.push(normal.x, normal.y, normal.z)
        this.color.push(color.r, color.g, color.b)
        this.wall.push(...surface, this.id)
      }
    }
  }

  /** A square beam from one point to another. `wide` is level, `high` goes across that. */
  beam(from: THREE.Vector3, to: THREE.Vector3, wide: number, high: number, color: THREE.Color, side?: THREE.Vector3) {
    const along = to.clone().sub(from).normalize()
    const across = (side ?? V(0, 0, 0).crossVectors(along, UP)).clone().normalize()
    const up = V(0, 0, 0).crossVectors(across, along).normalize()
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, u]) => across.clone().multiplyScalar((s * wide) / 2).addScaledVector(up, (u * high) / 2))
    const [start, end] = [from, to].map((p) => ring.map((r) => r.clone().add(p)))
    this.flat(start, along.clone().negate(), color)
    this.flat(end, along, color)
    ring.forEach((r, i) => {
      const j = (i + 1) % 4
      this.flat([start[i], start[j], end[j], end[i]], r.clone().add(ring[j]), color)
    })
  }

  /** An upright post with a square foot. */
  post(x: number, z: number, y0: number, y1: number, thick: number, color: THREE.Color) {
    this.beam(V(x, y0, z), V(x, y1, z), thick, thick, color, V(0, 0, 1))
  }

  /** An upright round column. */
  column(x: number, z: number, y0: number, y1: number, radius: number, color: THREE.Color) {
    const sides = 12
    const on = (i: number) => [Math.cos((i / sides) * Math.PI * 2), Math.sin((i / sides) * Math.PI * 2)]
    for (let i = 0; i < sides; i++) {
      const [[ax, az], [bx, bz]] = [on(i), on(i + 1)]
      const foot = (px: number, pz: number, y: number) => V(x + px * radius, y, z + pz * radius)
      this.flat([foot(ax, az, y0), foot(bx, bz, y0), foot(bx, bz, y1), foot(ax, az, y1)], V(ax + bx, 0, az + bz), color)
    }
  }

  /** A level face over an outline of x and z, seen from above or from below. */
  level(outline: [number, number][], y: number, seenFrom: 'above' | 'below', color: THREE.Color) {
    const out = V(0, seenFrom === 'above' ? 1 : -1, 0)
    for (const triangle of THREE.ShapeUtils.triangulateShape(outline.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      this.flat(triangle.map((i) => V(outline[i][0], y, outline[i][1])), out, color)
    }
  }

  /** A slab over an outline of x and z, open below. */
  slab(outline: [number, number][], y0: number, y1: number, color: THREE.Color) {
    const area = outline.reduce((sum, [x, z], i) => {
      const [nx, nz] = outline[(i + 1) % outline.length]
      return sum + x * nz - nx * z
    }, 0)
    this.level(outline, y1, 'above', color)
    outline.forEach(([x, z], i) => {
      const [nx, nz] = outline[(i + 1) % outline.length]
      const out = V(nz - z, 0, x - nx).multiplyScalar(Math.sign(area))
      this.flat([V(x, y0, z), V(nx, y0, nz), V(nx, y1, nz), V(x, y1, z)], out, color)
    })
  }

  build(x: number, z: number) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    geometry.setAttribute('aWall', new THREE.Float32BufferAttribute(this.wall, 4))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    return geometry.translate(x, 0, z)
  }
}
