import * as THREE from 'three'

/*
 * Hipped roofs over footprints of any shape, with clay tiles, straight eaves and a smooth cap along each ridge and
 * hip. The tiles are drawn by the building shader.
 */

/** One roll and one pan, across the slope. The building shader uses the same number. */
export const TILE_PITCH = 0.62
/** One row of tiles, down the slope as seen from above. */
export const TILE_COURSE = 0.8

/** How far the eaves stand out from the walls, where there is room. */
export const EAVES = 0.5
const STEEPEST = 0.56
const HIGHEST = 3.3

/** Codes in aWall.x that tell the building shader what a surface is made of. 0 and up are window columns. */
export const SURFACE = { plain: -1, tiles: -2, brick: -3, timber: -4 } as const

type Edge = {
  a: THREE.Vector2
  b: THREE.Vector2
  along: THREE.Vector2
  /** Unit vector from the edge into the footprint, which is also straight up the slope. */
  inward: THREE.Vector2
}
type HalfPlane = { normal: THREE.Vector2; offset: number }
/** Convex part of a roof face. */
type Piece = THREE.Vector2[]

function edgesOf(points: THREE.Vector2[]): Edge[] {
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    const along = b.clone().sub(a).normalize()
    return { a, b, along, inward: new THREE.Vector2(-along.y, along.x) }
  })
}

const depthFrom = (edge: Edge, p: THREE.Vector2) => (p.x - edge.a.x) * edge.inward.x + (p.y - edge.a.y) * edge.inward.y

/** Side of the line halfway between two edges on which `edge` is the one that shapes the roof. */
function towards(edge: Edge, other: Edge): HalfPlane {
  const normal = edge.inward.clone().sub(other.inward)
  const offset = other.a.dot(other.inward) - edge.a.dot(edge.inward)
  const middle = edge.a.clone().add(edge.b).multiplyScalar(0.5)
  if (middle.dot(normal) + offset > 0) return { normal: normal.negate(), offset: -offset }
  return { normal, offset }
}

/** Splits a convex piece along a line. Points with a value of zero or less are inside. */
function split(piece: Piece, plane: HalfPlane): [inside: Piece, outside: Piece] {
  const inside: Piece = []
  const outside: Piece = []
  const value = piece.map((p) => p.dot(plane.normal) + plane.offset)
  piece.forEach((here, i) => {
    const j = (i + 1) % piece.length
    const inHere = value[i] <= 1e-6
    ;(inHere ? inside : outside).push(here)
    if (inHere === value[j] <= 1e-6) return
    const p = here.clone().lerp(piece[j], value[i] / (value[i] - value[j]))
    inside.push(p)
    outside.push(p)
  })
  return [inside, outside]
}

const areaOf = (piece: Piece) => Math.abs(THREE.ShapeUtils.area(piece))
const solid = (piece: Piece) => piece.length > 2 && areaOf(piece) > 1e-3

/** Cuts the footprint into the part of the roof that slopes up from each edge. */
function faces(points: THREE.Vector2[]): Piece[][] {
  const edges = edgesOf(points)
  const n = edges.length
  const start: Piece[] = THREE.ShapeUtils.triangulateShape(points, []).map((triangle) => triangle.map((i) => points[i]))
  /** Where each edge has any say: in front of it, between the lines that halve its two corners. */
  const zones = edges.map((edge, i) => {
    const front: HalfPlane = { normal: edge.inward.clone().negate(), offset: edge.a.dot(edge.inward) }
    return [front, towards(edge, edges[(i + n - 1) % n]), towards(edge, edges[(i + 1) % n])]
  })

  return edges.map((edge, i) => {
    let pieces = start
    for (const plane of zones[i]) pieces = pieces.map((piece) => split(piece, plane)[0]).filter(solid)
    edges.forEach((other, j) => {
      if (j === i) return
      const lower: HalfPlane = {
        normal: edge.inward.clone().sub(other.inward),
        offset: other.a.dot(other.inward) - edge.a.dot(edge.inward),
      }
      pieces = pieces.flatMap((piece) => {
        const kept: Piece[] = []
        let rest = piece
        for (const plane of zones[j]) {
          const [inside, outside] = split(rest, plane)
          if (solid(outside)) kept.push(outside)
          rest = inside
          if (!solid(rest)) return kept
        }
        const [mine] = split(rest, lower)
        if (solid(mine)) kept.push(mine)
        return kept
      })
    })
    return pieces
  })
}

/** Distance from the sides to the middle of the roof. */
function deepestIn(points: THREE.Vector2[]) {
  const box = new THREE.Box2().setFromPoints(points)
  const flat = points.map((p): [number, number] => [p.x, p.y])
  let deepest = 0
  const steps = 22
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const x = THREE.MathUtils.lerp(box.min.x, box.max.x, i / steps)
      const y = THREE.MathUtils.lerp(box.min.y, box.max.y, j / steps)
      deepest = Math.max(deepest, depthInside(x, y, flat))
    }
  }
  return Math.max(deepest, 0.1)
}

/** Distance to the nearest side, or 0 outside. */
function depthInside(x: number, y: number, points: [number, number][]) {
  let inside = false
  let nearest = Infinity
  points.forEach(([bx, by], i) => {
    const [ax, ay] = points[(i + points.length - 1) % points.length]
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside
    const dx = bx - ax
    const dy = by - ay
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, y - ay - dy * t))
  })
  return inside ? nearest : 0
}

export type RoofPlan = ReturnType<typeof roofPlan>

/** How steep and how deep the roof is, for an outline of its eaves in shape space. */
export function roofPlan(outline: THREE.Vector2[]) {
  const depth = deepestIn(outline)
  // Wide halls get a gentler slope, or they would grow a mountain.
  return { outline, depth, slope: Math.min(STEEPEST, HIGHEST / depth) }
}

/** Height of the roof above its eaves over a point in shape space. */
export function roofRise({ outline, slope }: Pick<RoofPlan, 'outline' | 'slope'>, p: THREE.Vector2) {
  return slope * depthInside(p.x, p.y, outline.map((q): [number, number] => [q.x, q.y]))
}

/** Collects bare triangles. Shape space is [x, -z], so y comes in as a height. */
class Sheet {
  private readonly position: number[] = []
  private readonly color: number[] = []
  private readonly wall: number[] = []
  private readonly normal: number[] = []
  private readonly id: number

  constructor(id: number) {
    this.id = id
  }

  /** Flat, unless the corners come with normals of their own. */
  triangle(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: THREE.Color,
    surface: [number, number, number],
    normals?: [THREE.Vector3, THREE.Vector3, THREE.Vector3],
  ) {
    const flat = normals ? null : b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    for (const [i, v] of [a, b, c].entries()) {
      const { x, y, z } = normals?.[i] ?? (flat as THREE.Vector3)
      this.normal.push(x, y, z)
      this.position.push(v.x, v.y, v.z)
      this.color.push(color.r, color.g, color.b)
      this.wall.push(...surface, this.id)
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color, surface: [number, number, number]) {
    this.triangle(a, b, c, color, surface)
    this.triangle(a, c, d, color, surface)
  }

  build() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    geometry.setAttribute('aWall', new THREE.Float32BufferAttribute(this.wall, 4))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    return geometry
  }
}

const PLAIN: [number, number, number] = [SURFACE.plain, 0, 0]

/** Sides of a half-round cap. */
const CAP_SIDES = 6

/** Half-round cap from `from` to `to`. Open underneath. */
function halfPipe(sheet: Sheet, from: THREE.Vector3, to: THREE.Vector3, radius: number, color: THREE.Color) {
  const along = to.clone().sub(from).normalize()
  const side = new THREE.Vector3(0, 1, 0).cross(along).normalize()
  const up = along.clone().cross(side)
  const outs = Array.from({ length: CAP_SIDES + 1 }, (_, i) => {
    // A little past half round, so no gap shows at the sides.
    const a = THREE.MathUtils.lerp(-0.25, Math.PI + 0.25, i / CAP_SIDES)
    return side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
  })
  const start = outs.map((out) => from.clone().addScaledVector(out, radius))
  const end = outs.map((out) => to.clone().addScaledVector(out, radius))
  for (let i = 0; i < CAP_SIDES; i++) {
    const j = i + 1
    sheet.triangle(start[i], end[j], end[i], color, PLAIN, [outs[i], outs[j], outs[i]])
    sheet.triangle(start[i], start[j], end[j], color, PLAIN, [outs[i], outs[j], outs[j]])
  }
}

/** Ball that closes the end of a cap, or the joint where several meet. */
function knob(sheet: Sheet, at: THREE.Vector3, radius: number, color: THREE.Color) {
  const around = 7
  const rings = 2
  const out = (ring: number, i: number) => {
    // From a little below the middle up to the top.
    const lift = THREE.MathUtils.lerp(-0.2, Math.PI / 2, ring / rings)
    const a = (i / around) * Math.PI * 2
    return new THREE.Vector3(Math.cos(a) * Math.cos(lift), Math.sin(lift), -Math.sin(a) * Math.cos(lift))
  }
  const on = (v: THREE.Vector3) => at.clone().addScaledVector(v, radius)
  for (let ring = 0; ring < rings; ring++) {
    for (let i = 0; i < around; i++) {
      const [a, b, c, d] = [out(ring, i), out(ring, i + 1), out(ring + 1, i + 1), out(ring + 1, i)]
      sheet.triangle(on(a), on(b), on(c), color, PLAIN, [a, b, c])
      if (ring < rings - 1) sheet.triangle(on(a), on(c), on(d), color, PLAIN, [a, c, d])
    }
  }
}

type Line = { from: THREE.Vector2; to: THREE.Vector2; edge: Edge }

/** Least that two faces turn away from each other for a cap to go between them. Flatter ones pass for one face. */
const LEAST_BEND = 0.5
/** Distance within which lines count as the same, and ends as touching. */
const TOUCHING = 0.04

/** The ridges and hips: every line where two faces meet and fall away to both sides. */
function crests(pieces: Piece[][], edges: Edge[]): Line[] {
  const found: Line[] = []
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const bend = edges[i].inward.clone().sub(edges[j].inward)
      if (bend.length() < LEAST_BEND) continue
      // Both faces are equally high along one line only, so all they share lies on it.
      const across = bend.clone().normalize()
      const along = new THREE.Vector2(-across.y, across.x)
      const level = (edges[i].a.dot(edges[i].inward) - edges[j].a.dot(edges[j].inward)) / bend.length()
      /** Stretches of that line which a face borders on, with the face lying downhill of it. */
      const stretches = (face: Piece[], downhill: number) =>
        face.flatMap((piece) => {
          const off = piece.map((p) => p.dot(across) - level)
          const on = piece.filter((_, k) => Math.abs(off[k]) < TOUCHING)
          if (on.length < 2 || !off.some((d) => d * downhill > TOUCHING) || off.some((d) => d * downhill < -TOUCHING)) return []
          const reach = on.map((p) => p.dot(along))
          return [[Math.min(...reach), Math.max(...reach)]]
        })
      const mine = stretches(pieces[i], -1)
      const theirs = stretches(pieces[j], 1)
      const shared = mine
        .flatMap(([a, b]) => theirs.map(([c, d]) => [Math.max(a, c), Math.min(b, d)]))
        .filter(([a, b]) => b - a > 1e-3)
        .sort((a, b) => a[0] - b[0])
      const joined: number[][] = []
      for (const [a, b] of shared) {
        const last = joined[joined.length - 1]
        if (last && a < last[1] + TOUCHING) last[1] = Math.max(last[1], b)
        else joined.push([a, b])
      }
      const at = (t: number) => along.clone().multiplyScalar(t).addScaledVector(across, level)
      for (const [a, b] of joined) if (b - a > 0.08) found.push({ from: at(a), to: at(b), edge: edges[i] })
    }
  }
  return found
}

/** Widest cap, and its width as a share of the roof's depth on small houses. */
const CAP_RADIUS = 0.17
const CAP_SHARE = 0.11

export type RoofPaint = { tiles: THREE.Color; id: number }

/** The tiled roof itself: faces, eaves and ridge caps. */
export function createRoof(plan: RoofPlan, eavesHeight: number, { tiles, id }: RoofPaint): THREE.BufferGeometry {
  const { outline, slope } = plan
  const sheet = new Sheet(id)
  const edges = edgesOf(outline)
  const pieces = faces(outline)
  const lifted = (p: THREE.Vector2, edge: Edge, extra = 0) =>
    new THREE.Vector3(p.x, eavesHeight + Math.max(0, depthFrom(edge, p)) * slope + extra, -p.y)
  const cap = tiles.clone().multiplyScalar(1.06)
  const lip = tiles.clone().multiplyScalar(0.72)

  pieces.forEach((face, i) => {
    const edge = edges[i]
    // Downhill on the map, in world x and z.
    const down: [number, number, number] = [SURFACE.tiles, -edge.inward.x, edge.inward.y]
    for (const piece of face) {
      const corners = piece.map((p) => lifted(p, edge))
      if (THREE.ShapeUtils.area(piece) < 0) corners.reverse()
      for (let k = 1; k < corners.length - 1; k++) sheet.triangle(corners[0], corners[k], corners[k + 1], tiles, down)
    }

    // The tiles' own thickness, seen from the side.
    const a = lifted(edge.a, edge)
    const b = lifted(edge.b, edge)
    const drop = new THREE.Vector3(0, -0.1, 0)
    sheet.quad(a.clone().add(drop), b.clone().add(drop), b, a, lip, PLAIN)
  })

  const radius = Math.min(CAP_RADIUS, plan.depth * CAP_SHARE)
  const ends: THREE.Vector3[] = []
  for (const { from, to, edge } of crests(pieces, edges)) {
    // Caps stop just short of the eaves, so that their round ends stay on the roof.
    const inset = to.clone().sub(from).setLength(Math.min(radius, from.distanceTo(to) / 3))
    if (depthFrom(edge, from) < TOUCHING) from.add(inset)
    if (depthFrom(edge, to) < TOUCHING) to.sub(inset)
    const [start, end] = [lifted(from, edge, 0.02), lifted(to, edge, 0.02)]
    halfPipe(sheet, start, end, radius, cap)
    for (const p of [start, end]) if (!ends.some((q) => q.distanceTo(p) < radius * 0.5)) ends.push(p)
  }
  for (const p of ends) knob(sheet, p, radius, cap)
  return sheet.build()
}

const CROSS = new THREE.Color('#fbf6ea')

/** Cross on top of a roof. `turn` is the direction its arms point in, `foot` the height it starts from. */
export function createCross(at: THREE.Vector2, foot: number, peak: number, turn: number, id: number): THREE.BufferGeometry {
  const sheet = new Sheet(id)
  const beam = (halfWidth: number, halfDepth: number, y0: number, y1: number) => {
    const corner = (sx: number, sy: number, y: number) => {
      const p = new THREE.Vector2(sx * halfWidth, sy * halfDepth).rotateAround(new THREE.Vector2(), turn).add(at)
      return new THREE.Vector3(p.x, y, -p.y)
    }
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
    ring.forEach(([sx, sy], i) => {
      const [tx, ty] = ring[(i + 1) % 4]
      sheet.quad(corner(sx, sy, y0), corner(tx, ty, y0), corner(tx, ty, y1), corner(sx, sy, y1), CROSS, PLAIN)
    })
    sheet.quad(corner(-1, -1, y1), corner(1, -1, y1), corner(1, 1, y1), corner(-1, 1, y1), CROSS, PLAIN)
    sheet.quad(corner(-1, 1, y0), corner(1, 1, y0), corner(1, -1, y0), corner(-1, -1, y0), CROSS, PLAIN)
  }
  const thick = 0.17
  beam(0.42, 0.42, foot, peak + 0.22)
  beam(thick, thick, peak, peak + 3)
  // A hair deeper than the post, so their faces do not flicker through each other.
  beam(0.92, thick + 0.01, peak + 1.85, peak + 1.85 + thick * 2)
  return sheet.build()
}

const BRICK = new THREE.Color('#9a6a52')

/** Brick chimney with a wider top course, standing through the roof. `turn` lines it up with the walls. */
export function createChimney(at: THREE.Vector2, base: number, top: number, turn: number, id: number): THREE.BufferGeometry {
  const sheet = new Sheet(id)
  const box = (half: number, y0: number, y1: number, color: THREE.Color) => {
    const corner = (sx: number, sy: number, y: number) => {
      const p = new THREE.Vector2(sx * half, sy * half).rotateAround(new THREE.Vector2(), turn).add(at)
      return new THREE.Vector3(p.x, y, -p.y)
    }
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
    ring.forEach(([sx, sy], i) => {
      const [tx, ty] = ring[(i + 1) % 4]
      const a = corner(sx, sy, y0)
      const b = corner(tx, ty, y0)
      const along = b.clone().sub(a).normalize()
      sheet.quad(a, b, corner(tx, ty, y1), corner(sx, sy, y1), color, [SURFACE.brick, along.x, along.z])
    })
    sheet.quad(corner(-1, -1, y1), corner(1, -1, y1), corner(1, 1, y1), corner(-1, 1, y1), color, PLAIN)
  }
  box(0.52, base, top, BRICK)
  box(0.64, top - 0.34, top, BRICK.clone().multiplyScalar(0.86))
  box(0.3, top, top + 0.12, new THREE.Color('#3a3432'))
  return sheet.build()
}
