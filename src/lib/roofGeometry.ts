import * as THREE from 'three'

/*
 * Hipped roofs over footprints of any shape, dressed like a clay tile roof: half-round rolls with flat pans between
 * them, rows that overlap, and thick ridge caps with a collar at every joint. The rows and pans are drawn by the
 * building shader; the caps and the rolls' ends at the eaves are modelled, so the outline is right too.
 */

/** One roll and one pan, across the slope. The building shader uses the same number. */
export const TILE_PITCH = 0.62
/** One row of tiles, down the slope as seen from above. */
export const TILE_COURSE = 0.8
const ROLL_RADIUS = TILE_PITCH * 0.3

/** How far the eaves stand out from the walls. */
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
/** A corner, and which other roof face the side that starts there borders on. */
type Corner = { p: THREE.Vector2; border: number }
type Piece = Corner[]

const NO_BORDER = -1

/** Drops corners that hardly turn and jogs too small to deserve a hip of their own. */
function simplify(points: THREE.Vector2[]): THREE.Vector2[] {
  let out = points.map((p) => p.clone())
  for (let changed = true; changed && out.length > 4; ) {
    changed = false
    for (let i = 0; i < out.length; i++) {
      const prev = out[(i + out.length - 1) % out.length]
      const here = out[i]
      const next = out[(i + 1) % out.length]
      const chord = next.clone().sub(prev)
      const off = Math.abs(chord.cross(here.clone().sub(prev))) / (chord.length() || 1)
      if (off < 0.32 || here.distanceTo(next) < 0.12) {
        out = out.filter((_, j) => j !== i)
        changed = true
        break
      }
    }
  }
  return out
}

/** Moves every side outwards by the same distance. */
export function widen(points: THREE.Vector2[], distance: number): THREE.Vector2[] {
  const n = points.length
  return points.map((p, i) => {
    const before = p.clone().sub(points[(i + n - 1) % n]).normalize()
    const after = points[(i + 1) % n].clone().sub(p).normalize()
    const out = new THREE.Vector2(before.y + after.y, -before.x - after.x)
    const turn = 1 + before.dot(after)
    // Very sharp corners would shoot far out.
    return p.clone().addScaledVector(out, distance / Math.max(turn, 0.6))
  })
}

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
function split(piece: Piece, plane: HalfPlane, border: number): [inside: Piece, outside: Piece] {
  const inside: Piece = []
  const outside: Piece = []
  const value = piece.map(({ p }) => p.dot(plane.normal) + plane.offset)
  piece.forEach((here, i) => {
    const j = (i + 1) % piece.length
    const inHere = value[i] <= 1e-6
    const inNext = value[j] <= 1e-6
    ;(inHere ? inside : outside).push(here)
    if (inHere === inNext) return
    const t = value[i] / (value[i] - value[j])
    const p = here.p.clone().lerp(piece[j].p, t)
    // Leaving a side, the cut itself comes next; entering it, the rest of the old side does.
    inside.push({ p, border: inHere ? border : here.border })
    outside.push({ p, border: inHere ? here.border : border })
  })
  return [inside, outside]
}

function areaOf(piece: Piece) {
  return Math.abs(THREE.ShapeUtils.area(piece.map(({ p }) => p)))
}
const solid = (piece: Piece) => piece.length > 2 && areaOf(piece) > 1e-3

/** Cuts the footprint into the part of the roof that slopes up from each edge. */
function faces(points: THREE.Vector2[]): Piece[][] {
  const edges = edgesOf(points)
  const n = edges.length
  const start: Piece[] = THREE.ShapeUtils.triangulateShape(points, []).map((triangle) =>
    triangle.map((i) => ({ p: points[i], border: NO_BORDER })),
  )
  /** Where each edge has any say: in front of it, between the lines that halve its two corners. */
  const zones = edges.map((edge, i) => {
    const front: HalfPlane = { normal: edge.inward.clone().negate(), offset: edge.a.dot(edge.inward) }
    return [front, towards(edge, edges[(i + n - 1) % n]), towards(edge, edges[(i + 1) % n])]
  })

  return edges.map((edge, i) => {
    let pieces = start
    const borders = [NO_BORDER, (i + n - 1) % n, (i + 1) % n]
    zones[i].forEach((plane, k) => {
      pieces = pieces.map((piece) => split(piece, plane, borders[k])[0]).filter(solid)
    })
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
          const [inside, outside] = split(rest, plane, NO_BORDER)
          if (solid(outside)) kept.push(outside)
          rest = inside
          if (!solid(rest)) return kept
        }
        const [mine] = split(rest, lower, j)
        if (solid(mine)) kept.push(mine)
        return kept
      })
    })
    return pieces
  })
}

/** Slope that keeps wide halls from growing a mountain. */
function slopeFor(points: THREE.Vector2[]) {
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
  return Math.min(STEEPEST, HIGHEST / Math.max(deepest, 0.1))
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

/** Outline of the eaves, and how steep the roof is, for a footprint in shape space. */
export function roofPlan(footprint: THREE.Vector2[]) {
  const outline = widen(simplify(footprint), EAVES)
  return { outline, slope: slopeFor(outline) }
}

/** Height of the roof above its eaves over a point in shape space. */
export function roofRise({ outline, slope }: ReturnType<typeof roofPlan>, p: THREE.Vector2) {
  return slope * depthInside(p.x, p.y, outline.map((q): [number, number] => [q.x, q.y]))
}

/** Collects bare triangles. Shape space is [x, -z], so y comes in as a height. */
class Sheet {
  private readonly position: number[] = []
  private readonly color: number[] = []
  private readonly wall: number[] = []
  private readonly id: number

  constructor(id: number) {
    this.id = id
  }

  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, surface: [number, number, number]) {
    for (const v of [a, b, c]) {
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
    geometry.computeVertexNormals()
    return geometry
  }
}

const PLAIN: [number, number, number] = [SURFACE.plain, 0, 0]

/** Half-round tile from `from` to `to`, wider at the start. Open underneath. */
function halfPipe(sheet: Sheet, from: THREE.Vector3, to: THREE.Vector3, wide: number, narrow: number, color: THREE.Color, steps = 6) {
  const along = to.clone().sub(from).normalize()
  const side = new THREE.Vector3(0, 1, 0).cross(along).normalize()
  const up = along.clone().cross(side)
  const ring = (centre: THREE.Vector3, radius: number) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      // A little past half round, so no gap shows at the sides.
      const a = THREE.MathUtils.lerp(-0.25, Math.PI + 0.25, i / steps)
      return centre.clone().addScaledVector(side, Math.cos(a) * radius).addScaledVector(up, Math.sin(a) * radius)
    })
  const start = ring(from, wide)
  const end = ring(to, narrow)
  for (let i = 0; i < steps; i++) {
    sheet.quad(start[i], end[i], end[i + 1], start[i + 1], color, PLAIN)
    sheet.triangle(from, start[i], start[i + 1], color, PLAIN)
    sheet.triangle(to, end[i + 1], end[i], color, PLAIN)
  }
}

type Line = { from: THREE.Vector2; to: THREE.Vector2; ridge: boolean; edge: Edge }

/** The lines where two faces meet, each found once and in one piece. */
function seams(pieces: Piece[][], edges: Edge[]): Line[] {
  const found = new Map<string, { i: number; points: THREE.Vector2[]; ridge: boolean }>()
  pieces.forEach((face, i) => {
    for (const piece of face) {
      const middle = piece.reduce((sum, { p }) => sum.add(p), new THREE.Vector2()).divideScalar(piece.length)
      piece.forEach(({ p, border }, k) => {
        const q = piece[(k + 1) % piece.length].p
        if (border === NO_BORDER || p.distanceTo(q) < 0.05) return
        // Going into the face from here leads downhill on a ridge or hip, uphill in a valley.
        const across = new THREE.Vector2(-(q.y - p.y), q.x - p.x)
        if (across.dot(middle.clone().sub(p)) < 0) across.negate()
        const ridge = across.dot(edges[i].inward) < 0
        const key = `${Math.min(i, border)}-${Math.max(i, border)}-${ridge}`
        const seam = found.get(key) ?? { i, points: [], ridge }
        seam.points.push(p, q)
        found.set(key, seam)
      })
    }
  })
  return [...found.values()].map(({ i, points, ridge }) => {
    const edge = edges[i]
    let best: Line = { from: points[0], to: points[1], ridge, edge }
    let longest = 0
    for (const a of points) {
      for (const b of points) {
        const d = a.distanceTo(b)
        if (d > longest) {
          longest = d
          best = { from: a, to: b, ridge, edge }
        }
      }
    }
    return best
  })
}

const CAP_LENGTH = 0.95
const CAP_RADIUS = 0.25

export type RoofPaint = { tiles: THREE.Color; id: number }

/** The tiled roof itself: faces, ridge caps, and the ends of the rolls along the eaves. */
export function createRoof(plan: ReturnType<typeof roofPlan>, eavesHeight: number, { tiles, id }: RoofPaint): THREE.BufferGeometry {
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
      const corners = piece.map(({ p }) => lifted(p, edge))
      if (THREE.ShapeUtils.area(piece.map(({ p }) => p)) < 0) corners.reverse()
      for (let k = 1; k < corners.length - 1; k++) sheet.triangle(corners[0], corners[k], corners[k + 1], tiles, down)
    }

    // The tiles' own thickness, seen from the side.
    const a = lifted(edge.a, edge)
    const b = lifted(edge.b, edge)
    const drop = new THREE.Vector3(0, -0.1, 0)
    sheet.quad(a.clone().add(drop), b.clone().add(drop), b, a, lip, PLAIN)

    // Rolls run out over the edge, in step with the ones the shader draws: middles at half pitches.
    const across = new THREE.Vector2(edge.inward.y, edge.inward.x)
    const at = (p: THREE.Vector2) => p.x * -across.x + -p.y * -across.y
    const [ua, ub] = [at(edge.a), at(edge.b)]
    const low = Math.min(ua, ub) + ROLL_RADIUS
    const high = Math.max(ua, ub) - ROLL_RADIUS
    for (let k = Math.ceil(low / TILE_PITCH - 0.5); (k + 0.5) * TILE_PITCH <= high; k++) {
      const foot = edge.a.clone().lerp(edge.b, ((k + 0.5) * TILE_PITCH - ua) / (ub - ua))
      const tip = foot.clone().addScaledVector(edge.inward, -0.12)
      const from = new THREE.Vector3(tip.x, eavesHeight - 0.12 * slope, -tip.y)
      const inside = foot.clone().addScaledVector(edge.inward, 0.3)
      halfPipe(sheet, from, new THREE.Vector3(inside.x, eavesHeight + 0.3 * slope, -inside.y), ROLL_RADIUS, ROLL_RADIUS * 0.86, tiles, 5)
    }
  })

  for (const { from, to, ridge, edge } of seams(pieces, edges)) {
    if (!ridge) continue
    let a = lifted(from, edge, 0.03)
    let b = lifted(to, edge, 0.03)
    // Laid from the bottom up, each cap over the one below it.
    if (a.y > b.y) [a, b] = [b, a]
    const length = a.distanceTo(b)
    const count = Math.max(1, Math.round(length / CAP_LENGTH))
    const step = b.clone().sub(a).divideScalar(count)
    for (let k = 0; k < count; k++) {
      const start = a.clone().addScaledVector(step, k - (k === 0 ? 0.1 : 0.12))
      const shade = cap.clone().multiplyScalar(0.94 + 0.1 * Math.abs(Math.sin(k * 12.9 + length * 7.1)))
      halfPipe(sheet, start, a.clone().addScaledVector(step, k + 1), CAP_RADIUS, CAP_RADIUS * 0.78, shade)
    }
  }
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
