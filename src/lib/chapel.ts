import * as THREE from 'three'
import { CHAPEL } from '../data/campus'
import { SURFACE } from './roofGeometry'
import { SCALE, toWorld } from './space'

/*
 * The Henry R. Luce Chapel, after photographs: four gabled arms under one red roof, and an open steeple on the middle.
 * It is put together from flat faces and beams.
 *
 * Each arm is made on its own and then turned into place. On an arm, x runs from the middle of the chapel out to the
 * tip of the gable, and z across it. All in world units.
 */

const WALLS = CHAPEL.reach * SCALE
/** From the middle to the tip of a gable, eaves included. */
const EAVES = WALLS * 1.13
/** Shape of an arm, as shares of its reach: tip of the gable, side of the gable, nook between two arms. */
const TIP: [number, number] = [1, 0]
const SIDE: [number, number] = [0.74, 0.517]
const NOOK: [number, number] = [0.508, 0.508]

const FLOOR = 0.5
/** Height of the roof at the tip of a gable, and how much it climbs from there to the middle. */
const GABLE = 3.05
const CLIMB = 1.25
/** How much it falls to each side, over a distance of one reach. */
const FALL = 3.1
const THICK = 0.22

const PAINT = {
  white: new THREE.Color('#f1eee6'),
  shade: new THREE.Color('#d9d3c6'),
  under: new THREE.Color('#5f6460'),
  dark: new THREE.Color('#43302a'),
  frame: new THREE.Color('#2e2421'),
  glass: new THREE.Color('#cdc3ab'),
  blue: new THREE.Color('#2456b8'),
  carved: new THREE.Color('#7d4a2b'),
  gold: new THREE.Color('#d9a94a'),
  slate: new THREE.Color('#45454f'),
  rib: new THREE.Color('#6c6b74'),
  louver: new THREE.Color('#96433a'),
  gap: new THREE.Color('#4e2522'),
  steel: new THREE.Color('#43302d'),
  paving: new THREE.Color('#cdbfa4'),
  step: new THREE.Color('#b99a75'),
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)

/** Height of the roof over a point of an arm. */
const roofAt = (x: number, z: number) => GABLE + (1 - x / EAVES) * CLIMB - (Math.abs(z) / EAVES) * FALL

/** Collects flat faces, turned about the middle of the chapel. */
class Model {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly wall: number[] = []
  private readonly turn = new THREE.Matrix4()
  private readonly id: number

  constructor(id: number) {
    this.id = id
  }

  /** Turns everything that follows, in degrees clockwise from east. */
  face(degrees: number) {
    this.turn.makeRotationY(-THREE.MathUtils.degToRad(degrees))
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

  /** An upright post with a square foot in line with the arm. */
  post(x: number, z: number, y0: number, y1: number, thick: number, color: THREE.Color) {
    this.beam(V(x, y0, z), V(x, y1, z), thick, thick, color, V(0, 0, 1))
  }

  /** A slab over an outline of x and z, going around the middle of the chapel or of itself. */
  slab(outline: [number, number][], y0: number, y1: number, color: THREE.Color) {
    const area = outline.reduce((sum, [x, z], i) => {
      const [nx, nz] = outline[(i + 1) % outline.length]
      return sum + x * nz - nx * z
    }, 0)
    for (const triangle of THREE.ShapeUtils.triangulateShape(outline.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      this.flat(triangle.map((i) => V(outline[i][0], y1, outline[i][1])), UP, color)
    }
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

/** The four arms, each `share` of its full size. */
function outline(share: number): [number, number][] {
  return [0, 1, 2, 3].flatMap((arm) => {
    const [cos, sin] = [[1, 0, -1, 0][arm], [0, 1, 0, -1][arm]]
    return [[SIDE[0], -SIDE[1]], TIP, SIDE, NOOK].map(([x, z]): [number, number] => [(x * cos - z * sin) * share, (x * sin + z * cos) * share])
  })
}

function roof(model: Model, tiles: THREE.Color, turn: number) {
  const ridge = tiles.clone().multiplyScalar(1.1)
  for (const s of [-1, 1]) {
    const at = ([x, z]: [number, number], drop = 0) => V(x * EAVES, roofAt(x * EAVES, z * EAVES) - drop, z * EAVES * s)
    // Downhill over the ground, which the tiles follow. The shader wants it as it lies on the map.
    const down = new THREE.Vector2(CLIMB, FALL * s).normalize().rotateAround(new THREE.Vector2(), THREE.MathUtils.degToRad(turn))
    model.flat([at([0, 0]), at(TIP), at(SIDE), at(NOOK)], UP, tiles, [SURFACE.tiles, down.x, down.y])
    model.flat([at([0, 0], THICK), at(TIP, THICK), at(SIDE, THICK), at(NOOK, THICK)], V(0, -1, 0), PAINT.shade)
    // White boards along the edge, standing a little above the tiles.
    model.beam(at(TIP, THICK * 0.42), at(SIDE, THICK * 0.42), 0.13, THICK * 1.35, PAINT.white)
    model.beam(at(SIDE, THICK * 0.42), at(NOOK, THICK * 0.42), 0.13, THICK * 1.35, PAINT.white)
  }
  model.beam(V(1, roofAt(1, 0) + 0.01, 0), V(EAVES - 0.05, roofAt(EAVES - 0.05, 0) + 0.01, 0), 0.16, 0.1, ridge)
  // Gutter to the nook, with a pair of floodlights beside it.
  const gutter = (t: number) => V(NOOK[0] * EAVES * t, roofAt(NOOK[0] * EAVES * t, NOOK[1] * EAVES * t) + 0.01, NOOK[1] * EAVES * t)
  model.beam(gutter(0.45), gutter(0.99), 0.12, 0.05, tiles.clone().multiplyScalar(0.7))
  for (const s of [-1, 1]) {
    const foot = gutter(0.82).add(V(-0.13 * s, 0.02, 0.13 * s))
    model.beam(foot, foot.clone().add(V(0, 0.16, 0)), 0.04, 0.04, PAINT.frame, V(1, 0, 0))
    model.beam(foot.clone().add(V(0.06, 0.13, 0.06)), foot.clone().add(V(-0.08, 0.23, -0.08)), 0.13, 0.09, PAINT.frame)
  }
}

/** Height where the dark shutters end and the windows below the roof start. */
const LINTEL = 1.62

/** The gable end of an arm and the short walls beside it. The entrance has doors in the middle. */
function gable(model: Model, entrance: boolean) {
  for (const s of [-1, 1]) {
    const tip = V(TIP[0] * WALLS, 0, 0)
    const side = V(SIDE[0] * WALLS, 0, SIDE[1] * WALLS * s)
    const nook = V(NOOK[0] * WALLS, 0, NOOK[1] * WALLS * s)

    /** A panel from share `a` to share `b` of a wall. It ends under the roof where `y1` is left out. */
    const panels = (from: THREE.Vector3, to: THREE.Vector3) => {
      const run = to.clone().sub(from)
      const out = V(run.z, 0, -run.x).normalize()
      if (out.dot(from.clone().add(to)) < 0) out.negate()
      const point = (t: number, away: number) => from.clone().addScaledVector(run, t).addScaledVector(out, away)
      const under = (t: number) => {
        const p = point(t, 0)
        return roofAt(p.x, p.z) - THICK
      }
      return {
        out,
        point,
        under,
        panel(a: number, b: number, y0: number, y1: number | null, away: number, color: THREE.Color, surface?: [number, number, number]) {
          const [p, q] = [point(a, away), point(b, away)]
          const [pTop, qTop] = [y1 ?? under(a) - 0.08, y1 ?? under(b) - 0.08]
          if (pTop <= y0 && qTop <= y0) return
          model.flat([p.clone().setY(y0), q.clone().setY(y0), q.clone().setY(qTop), p.clone().setY(pTop)], out, color, surface)
        },
        /** An upright bar on the wall. */
        bar(t: number, y0: number, y1: number, wide: number, away: number, color: THREE.Color) {
          if (y1 - y0 < 0.03) return
          const p = point(t, away)
          model.beam(p.clone().setY(y0), p.clone().setY(y1), wide, 0.05, color, run)
        },
        /** A level bar on the wall. */
        rail(a: number, b: number, y: number, high: number, away: number, deep: number, color: THREE.Color) {
          model.beam(point(a, away).setY(y), point(b, away).setY(y), deep, high, color)
        },
      }
    }

    const front = panels(tip, side)
    front.panel(0, 1, FLOOR, null, 0, PAINT.white)
    const bays: [number, number][] = [[0, 0.4], [0.47, 0.96]]
    for (const [i, [a, b]] of bays.entries()) {
      const doors = entrance && i === 0
      front.panel(a, b, FLOOR + 0.06, LINTEL - 0.09, 0.02, PAINT.dark)
      front.panel(a, b, LINTEL + 0.07, null, 0.02, PAINT.glass, [SURFACE.glass, 0, 0])
      const bars = i === 0 ? 3 : 4
      for (let k = 0; k <= bars; k++) {
        const t = THREE.MathUtils.lerp(a, b, k / bars)
        front.bar(t, LINTEL + 0.07, front.under(t) - 0.02, 0.05, 0.035, PAINT.frame)
        if (!doors) front.bar(t, FLOOR + 0.06, LINTEL - 0.09, 0.035, 0.03, PAINT.frame)
      }
      // The windows of the middle bay are high enough for a second row.
      if (i === 0) front.rail(a, b, LINTEL + 0.62, 0.045, 0.035, 0.05, PAINT.frame)
      // Sill of the slope, under the roof.
      model.beam(front.point(a, 0.035).setY(front.under(a) - 0.06), front.point(b, 0.035).setY(front.under(b) - 0.06), 0.05, 0.06, PAINT.frame)
    }
    front.rail(0, 1, LINTEL, 0.13, 0.05, 0.14, PAINT.white)
    // White posts from the ground to the roof, each with a beam that sticks out from under the eaves.
    for (const t of [0.435, 0.98]) {
      const foot = front.point(t, 0.05)
      model.post(foot.x, foot.z, -0.05, front.under(t) + 0.02, 0.22, PAINT.white)
      const edge = EAVES * TIP[0] - (Math.abs(foot.z) * (TIP[0] - SIDE[0])) / SIDE[1]
      // Low enough to clear the roof, which comes down on its way out.
      const y = roofAt(edge, Math.abs(foot.z) + 0.1) - THICK - 0.12
      model.beam(V(foot.x - 0.2, y, foot.z), V(edge + 0.16, y, foot.z), 0.22, 0.24, PAINT.white)
    }

    const short = panels(side, nook)
    short.panel(0, 1, FLOOR, null, 0, PAINT.white)
    short.panel(0.24, 0.86, FLOOR + 0.06, LINTEL - 0.09, 0.02, PAINT.dark)
    short.panel(0.24, 0.86, LINTEL + 0.02, null, 0.02, PAINT.glass, [SURFACE.glass, 0, 0])
    for (const t of [0.24, 0.55, 0.86]) short.bar(t, FLOOR + 0.06, short.under(t) - 0.08, 0.04, 0.03, PAINT.frame)

    if (!entrance) continue
    // Two carved leaves on blue glass on each side of the middle.
    const top = LINTEL - 0.2
    front.panel(0, 0.29, FLOOR, top, 0.05, PAINT.blue, [SURFACE.plain, 0, 0])
    for (const t of [0.012, 0.147, 0.282]) front.bar(t, FLOOR, top, 0.05, 0.065, PAINT.carved)
    for (const y of [FLOOR + 0.05, top - 0.03]) front.rail(0, 0.29, y, 0.07, 0.065, 0.05, PAINT.carved)
    for (const [from, to] of [[0.03, 0.13], [0.165, 0.265]]) {
      // The carving: a figure that leans to the middle.
      model.beam(front.point(to, 0.065).setY(FLOOR + 0.12), front.point(from, 0.065).setY(top - 0.14), 0.05, 0.1, PAINT.carved)
      model.beam(front.point(from, 0.065).setY(FLOOR + 0.14), front.point(to, 0.065).setY(FLOOR + 0.42), 0.05, 0.05, PAINT.carved)
    }
    front.bar(0.33, FLOOR, LINTEL, 0.12, 0.09, PAINT.white)
    // The name over the doors.
    front.rail(0, 0.2, LINTEL, 0.045, 0.13, 0.02, PAINT.gold)
  }
  // The beam under the tip of the gable.
  const head = V(WALLS - 0.2, GABLE - THICK - 0.14, 0)
  model.beam(head, head.clone().setX(EAVES + 0.16), 0.24, 0.24, PAINT.white)
}

/** A white railing: a thick beam that follows the steps down, on short posts. */
function railing(model: Model, path: THREE.Vector3[]) {
  path.slice(1).forEach((to, i) => {
    model.beam(path[i], to, 0.11, 0.13, PAINT.white)
    const middle = path[i].clone().lerp(to, 0.5)
    model.post(middle.x, middle.z, 0, middle.y, 0.09, PAINT.white)
  })
}

/** How far the terrace before the doors reaches from the middle of the chapel, in world units. */
const TERRACE = WALLS + 2.25

/** The terrace before the doors, with steps down to both sides. */
function terrace(model: Model) {
  const low = 0.3
  model.slab([[WALLS - 0.9, -1.15], [WALLS + 0.85, -1.15], [WALLS + 0.85, 1.15], [WALLS - 0.9, 1.15]], 0, FLOOR, PAINT.paving)
  model.slab([[WALLS + 0.85, -0.95], [WALLS + 1.05, -0.95], [WALLS + 1.05, 0.95], [WALLS + 0.85, 0.95]], 0, FLOOR - 0.1, PAINT.step)
  model.slab([[WALLS + 0.8, -1.2], [TERRACE, -1.2], [TERRACE, 1.2], [WALLS + 0.8, 1.2]], 0, low, PAINT.paving)
  // The wall at the front.
  model.slab([[TERRACE, -1.3], [TERRACE + 0.14, -1.3], [TERRACE + 0.14, 1.3], [TERRACE, 1.3]], 0, low + 0.3, PAINT.white)
  // Paving on the grass.
  model.slab([[WALLS + 0.9, -2.55], [TERRACE + 0.3, -2.55], [TERRACE + 0.3, 2.55], [WALLS + 0.9, 2.55]], 0, 0.05, PAINT.paving)
  for (const s of [-1, 1]) {
    const steps = 4
    for (let k = 0; k < steps; k++) {
      const [z0, z1] = [1.2 + k * 0.2, 1.2 + (k + 1) * 0.2]
      const y = low - ((k + 1) * (low - 0.05)) / (steps + 0.4)
      model.slab([[WALLS + 1.08, z0 * s], [TERRACE, z0 * s], [TERRACE, z1 * s], [WALLS + 1.08, z1 * s]], 0, y, k % 2 ? PAINT.paving : PAINT.step)
    }
    // Beside the doors.
    railing(model, [V(WALLS - 0.35, FLOOR + 0.34, 1.12 * s), V(WALLS + 0.45, FLOOR + 0.34, 1.12 * s), V(WALLS + 0.98, low + 0.32, 1.12 * s)])
    // Down both sides of the steps, level at first and at the end.
    for (const x of [WALLS + 1.02, TERRACE + 0.07]) {
      railing(model, [V(x, low + 0.33, 1.05 * s), V(x, low + 0.33, 1.3 * s), V(x, 0.36, 2.02 * s), V(x, 0.36, 2.5 * s)])
    }
  }
}

/** Half the width of the tower across its broad sides, and half the length of those, at some heights. */
const TOWER = [
  { y: 3, out: 1.55, half: 0.9 },
  { y: 3.75, out: 1.2, half: 0.72 },
  { y: 4.5, out: 0.95, half: 0.6 },
  { y: 5.3, out: 0.76, half: 0.5 },
] as const
/** How far the middle of a broad side stands out. */
const KEEL = 0.13
const CROWN = 5.52
/** Heights of the steeple above the tower. */
const COLLAR = 6.6
const PEAK = 7.75
const CROSS = 9.1
const ROD = 9.9

function between(y: number) {
  const i = Math.max(1, TOWER.findIndex((ring) => ring.y >= y))
  const [a, b] = [TOWER[i - 1], TOWER[i]]
  const t = (y - a.y) / (b.y - a.y)
  return { out: THREE.MathUtils.lerp(a.out, b.out, t), half: THREE.MathUtils.lerp(a.half, b.half, t) }
}

/** A quarter of the tower: the broad side over an arm, the louvered one next to it, and the steeple above both. */
function tower(model: Model) {
  const edge = (y: number, s: number) => {
    const { out, half } = between(y)
    return V(out, y, half * s)
  }
  const keel = (y: number) => V(between(y).out + KEEL, y, 0)
  /** The other end of the louvered side, which belongs to the next arm. */
  const beyond = (p: THREE.Vector3) => V(p.z, p.y, p.x)
  const slant = V(1, 0, 1).normalize()
  const top = TOWER[TOWER.length - 1].y

  for (let i = 1; i < TOWER.length; i++) {
    const [y0, y1] = [TOWER[i - 1].y, TOWER[i].y]
    for (const s of [-1, 1]) {
      model.flat([keel(y0), edge(y0, s), edge(y1, s), keel(y1)], V(1, 0.3, 0), PAINT.slate)
      model.beam(edge(y0, s), edge(y1, s), 0.12, 0.14, PAINT.white, V(1, 0, -s))
    }
    model.beam(keel(y0), keel(y1), 0.06, 0.05, PAINT.rib, V(0, 0, 1))
    model.flat([edge(y0, 1), beyond(edge(y0, 1)), beyond(edge(y1, 1)), edge(y1, 1)], V(1, 0.3, 1), PAINT.gap)
  }
  // Ribs that rise from the keel to both edges, like the veins of a leaf.
  for (const s of [-1, 1]) {
    for (let y = 3.55; y < 4.95; y += 0.3) model.beam(keel(y), edge(y + 0.32, s).lerp(keel(y + 0.32), 0.06), 0.045, 0.045, PAINT.rib)
  }
  // Louvers.
  for (let y = 3.32; y < top; y += 0.2) {
    const p = edge(y, 1).addScaledVector(slant, 0.02)
    model.beam(p, beyond(p), 0.12, 0.09, PAINT.louver)
  }

  // White band around the top, raised over the middle of the broad sides.
  const crown = TOWER[TOWER.length - 1]
  for (const s of [-1, 1]) {
    const [a, b] = [V(crown.out + KEEL + 0.03, 0, 0), V(crown.out + 0.03, 0, crown.half * s)]
    const [low, high] = [[top - 0.02, top - 0.2], [CROWN + 0.08, CROWN - 0.04]]
    model.flat([a.clone().setY(low[0]), b.clone().setY(low[1]), b.clone().setY(high[1]), a.clone().setY(high[0])], V(1, 0, 0), PAINT.white)
    model.flat([V(0, CROWN, 0), a.clone().setY(high[0]), b.clone().setY(high[1])], UP, PAINT.shade)
  }
  const corner = V(crown.out + 0.03, 0, crown.half)
  const next = beyond(corner)
  model.flat([corner.clone().setY(top - 0.2), next.clone().setY(top - 0.2), next.clone().setY(CROWN - 0.04), corner.clone().setY(CROWN - 0.04)], slant, PAINT.white)
  model.flat([V(0, CROWN, 0), corner.clone().setY(CROWN - 0.04), next.clone().setY(CROWN - 0.04)], UP, PAINT.shade)

  // Steeple, all beams and air. The lower half has posts at the edges, joined by rungs.
  const post = (y: number, s: number) => {
    const t = (y - CROWN) / (COLLAR - CROWN)
    return V(THREE.MathUtils.lerp(crown.out, 0.54, t), y, THREE.MathUtils.lerp(crown.half, 0.36, t) * s)
  }
  /** The beam over the middle of an arm, from the tower to the peak. */
  const spine = (y: number) => V(THREE.MathUtils.lerp(crown.out + KEEL, 0.1, (y - CROWN) / (PEAK - CROWN)), y, 0)
  /** The one over a louvered side, in the upper half. */
  const fin = (y: number) => slant.clone().multiplyScalar(THREE.MathUtils.lerp(0.62, 0.27, (y - COLLAR) / (PEAK - COLLAR))).setY(y)
  const steel = PAINT.steel
  model.beam(spine(CROWN - 0.1), spine(PEAK), 0.075, 0.075, steel, V(0, 0, 1))
  model.beam(fin(COLLAR - 0.35), fin(PEAK + 0.05), 0.07, 0.07, steel, V(1, 0, -1))
  for (const s of [-1, 1]) {
    model.beam(post(CROWN - 0.1, s), post(COLLAR, s), 0.085, 0.085, steel, V(0, 0, 1))
    for (let y = CROWN + 0.02; y < COLLAR - 0.2; y += 0.21) model.beam(spine(y), post(y + 0.17, s), 0.05, 0.05, steel)
    for (let y = COLLAR - 0.12; y < PEAK - 0.15; y += 0.24) {
      const end = fin(y + 0.2)
      if (s < 0) end.z = -end.z
      model.beam(spine(y), end, 0.045, 0.045, steel)
    }
  }
  for (let y = CROWN + 0.06; y <= COLLAR; y += 0.2) {
    const [a, b] = [post(y, 1), beyond(post(y, 1))]
    const over = a.clone().sub(b).setLength(0.1)
    model.beam(a.add(over), b.sub(over), 0.09, 0.055, steel)
  }
}

/** Mast, cross and lightning rod. The arms of the cross go across the entrance. */
function cross(model: Model) {
  const across = V(0, 0, 1)
  model.beam(V(0, CROWN - 0.1, 0), V(0, CROSS, 0), 0.14, 0.14, PAINT.steel, across)
  model.beam(V(0, CROSS - 0.5, -0.56), V(0, CROSS - 0.5, 0.56), 0.13, 0.14, PAINT.steel)
  model.beam(V(0, CROSS, 0), V(0, ROD, 0), 0.035, 0.035, PAINT.steel, across)
  model.beam(V(0, ROD, 0), V(0, ROD + 0.07, 0), 0.09, 0.09, PAINT.steel, across)
}

/** Height of the cross. The pin of the chapel stands on it. */
export const CHAPEL_TOP = ROD

/** The whole chapel. `id` is what the shader highlights it by. */
export function createChapel(tiles: THREE.Color, id: number): THREE.BufferGeometry {
  const model = new Model(id)
  model.face(CHAPEL.turn)
  model.slab(outline(WALLS * 0.93), -0.05, FLOOR - 0.15, PAINT.under)
  model.slab(outline(WALLS * 1.045), FLOOR - 0.2, FLOOR, PAINT.white)
  terrace(model)
  cross(model)
  for (let arm = 0; arm < 4; arm++) {
    const turn = CHAPEL.turn + arm * 90
    model.face(turn)
    roof(model, tiles, turn)
    gable(model, arm === 0)
    tower(model)
  }
  return model.build(...toWorld(CHAPEL.centre))
}
