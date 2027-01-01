import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { MapPoint, Plot } from '../data/types'
import { widen } from './eaves'
import { Model, UP, V } from './model'
import { square } from './outlines'
import { SURFACE, createRoof, roofPlan, roofRise, type RoofPlan } from './roofGeometry'
import { SCALE, toWorld } from './space'

/*
 * What the buildings that are modelled after photographs share: the plot they stand on, one side of them at a time,
 * their paint, and the small gables on their roofs. All in world units, in line with the walls and measured from the
 * centre of the plot.
 */

export type Point = [x: number, z: number]

export const PAINT = {
  white: new THREE.Color('#f0efea'),
  shade: new THREE.Color('#dad8cf'),
  boards: new THREE.Color('#cbc6b6'),
  plinth: new THREE.Color('#b8ab94'),
  brick: new THREE.Color('#a9573f'),
  step: new THREE.Color('#a8705a'),
  paving: new THREE.Color('#bda58f'),
  glass: new THREE.Color('#33404a'),
  frame: new THREE.Color('#23272b'),
  sign: new THREE.Color('#2a2c30'),
  coping: new THREE.Color('#6d7074'),
  stucco: new THREE.Color('#cdcdc8'),
  dormer: new THREE.Color('#ecdfc2'),
  door: new THREE.Color('#5b3a28'),
  lamp: new THREE.Color('#d8d2c2'),
  timber: new THREE.Color('#4a3026'),
}

/** One side of a building. `u` runs along it from its middle, and `d` straight out of it. */
export class Side {
  readonly model: Model
  readonly half: number
  /** Whether the building turns away at the start and at the end, and not towards you. */
  readonly corners: [boolean, boolean]
  private readonly middle: THREE.Vector3
  protected readonly along: THREE.Vector3
  protected readonly out: THREE.Vector3
  private windows = 0
  private readonly seed: number

  constructor(model: Model, from: Point, to: Point, out: Point, seed: number, corners: [boolean, boolean] = [true, true]) {
    this.model = model
    const [a, b] = [V(from[0], 0, from[1]), V(to[0], 0, to[1])]
    this.half = a.distanceTo(b) / 2
    this.middle = a.clone().add(b).multiplyScalar(0.5)
    this.along = b.sub(a).normalize()
    this.out = V(out[0], 0, out[1])
    this.seed = seed
    this.corners = corners
  }

  at(u: number, y: number, d: number) {
    return this.middle.clone().addScaledVector(this.along, u).addScaledVector(this.out, d).setY(y)
  }

  /** The spot along the side that is nearest to a point. */
  near([x, z]: Point) {
    return V(x, 0, z).sub(this.middle).dot(this.along)
  }

  /** A face in line with the wall. */
  panel(u0: number, u1: number, y0: number, y1: number, d: number, color: THREE.Color) {
    this.model.flat([this.at(u0, y0, d), this.at(u1, y0, d), this.at(u1, y1, d), this.at(u0, y1, d)], this.out, color)
  }

  /** A level face from `d0` out to `d1`. */
  level(u0: number, u1: number, y: number, d0: number, d1: number, seenFrom: 'above' | 'below', color: THREE.Color) {
    const out = V(0, seenFrom === 'above' ? 1 : -1, 0)
    this.model.flat([this.at(u0, y, d0), this.at(u1, y, d0), this.at(u1, y, d1), this.at(u0, y, d1)], out, color)
  }

  /** A face straight out of the wall, seen from one `way` along it. */
  end(u: number, y0: number, y1: number, d0: number, d1: number, way: number, color: THREE.Color) {
    this.model.flat([this.at(u, y0, d0), this.at(u, y0, d1), this.at(u, y1, d1), this.at(u, y1, d0)], this.along.clone().multiplyScalar(way), color)
  }

  /** A block on the wall, from `d0` out to `d1`. Its back is left out. */
  block(u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, color: THREE.Color) {
    this.panel(u0, u1, y0, y1, d1, color)
    this.end(u0, y0, y1, d0, d1, -1, color)
    this.end(u1, y0, y1, d0, d1, 1, color)
    this.level(u0, u1, y0, d0, d1, 'below', color)
    this.level(u0, u1, y1, d0, d1, 'above', color)
  }

  /** Dark glass in dark bars, `across` by `down` panes. Some are lit at night. */
  glass(u0: number, u1: number, y0: number, y1: number, d: number, across: number, down = 1) {
    const own: [number, number, number] = [SURFACE.pane, this.windows++, this.seed]
    this.model.flat([this.at(u0, y0, d), this.at(u1, y0, d), this.at(u1, y1, d), this.at(u0, y1, d)], this.out, PAINT.glass, own)
    const bar = 0.022
    for (let i = 0; i <= across; i++) {
      const u = THREE.MathUtils.lerp(u0 + bar, u1 - bar, i / across)
      this.panel(u - bar, u + bar, y0, y1, d + 0.012, PAINT.frame)
    }
    for (let i = 0; i <= down; i++) {
      const y = THREE.MathUtils.lerp(y0 + bar, y1 - bar, i / down)
      this.panel(u0, u1, y - bar, y + bar, d + 0.012, PAINT.frame)
    }
  }

  /** The outside part of an air conditioner. */
  machine(u: number, y: number, d: number) {
    this.block(u - 0.12, u + 0.12, y, y + 0.17, d, d + 0.12, PAINT.shade)
    this.panel(u - 0.075, u + 0.045, y + 0.025, y + 0.145, d + 0.13, PAINT.coping)
  }

  /** A round column that stands `d` before the wall. */
  column(u: number, y0: number, y1: number, d: number, radius: number, color: THREE.Color) {
    const foot = this.at(u, 0, d)
    this.model.column(foot.x, foot.z, y0, y1, radius, color)
  }
}

/** A roof on a plot: the outline of its eaves, their height, and how much it climbs over a distance of one. */
export type Roof = {
  edge: Point[]
  eaves: number
  slope: number
  /** Its own colour, where that is not the one of the whole building. */
  tiles?: THREE.Color
  /** The way to a higher roof or a wall that it runs into. There it has no slope of its own, which would stick out of the other. */
  into?: Point
}

type Gable = {
  /** Half its width. */
  half: number
  /** How far its face stands out from the wall, below zero for one that sits back on the roof. */
  d: number
  /** Height of its upright sides. */
  up: number
  /** How far the eaves below it stand out from the wall. */
  overhang: number
  /** How much its own roof climbs over a distance of one. It must stay below the ridge behind it, or it comes out on the far side. */
  pitch?: number
  color?: THREE.Color
}

/** A small gable on the slope of a roof above one side, with a dark opening. */
export function gable(side: Side, u: number, { eaves, slope }: Roof, tiles: THREE.Color, { half, d, up, overhang, pitch = 0.7, color = PAINT.dormer }: Gable) {
  const { model } = side
  const roofAt = (at: number) => eaves + (overhang - at) * slope
  /** Where the roof reaches a height. */
  const meets = (y: number) => overhang - (y - eaves) / slope
  const [foot, head] = [roofAt(d) - 0.06, roofAt(d) + up]
  const [rise, front] = [0.05, d + 0.14]
  const tip = head + half * pitch
  const outwards = side.at(0, 0, 1).sub(side.at(0, 0, 0))
  const along = side.at(1, 0, 0).sub(side.at(0, 0, 0))
  // Where it stands on the roof, so that nothing else is put there.
  const [wide, back] = [half + 0.12, meets(tip + rise)]
  model.raised.push([[-wide, front], [wide, front], [wide, back], [-wide, back]].map(([across, out]) => {
    const p = side.at(u + across, 0, out)
    return [p.x, p.z]
  }))
  const face = (corners: [number, number][], color: THREE.Color, before: number) =>
    model.flat(corners.map(([across, y]) => side.at(u + across, y, d + before)), outwards, color)
  face([[-half, foot], [half, foot], [half, head], [0, tip], [-half, head]], color, 0)
  const opening = half * 0.38
  // Its opening stays under the slopes of its roof.
  const lintel = Math.min(Math.max(head - 0.02, foot + 0.3), tip - opening * pitch - 0.03)
  face([[-opening, foot + 0.12], [opening, foot + 0.12], [opening, lintel], [-opening, lintel]], PAINT.frame, 0.012)
  for (const s of [-1, 1]) {
    if (up > 0) model.flat([side.at(u + s * half, foot, d), side.at(u + s * half, head, d), side.at(u + s * half, head, meets(head))], along.clone().multiplyScalar(s), color)
    // The roof stands out on all sides. Only bigger ones have room for tiles.
    const [edge, low] = [u + s * (half + 0.12), head - 0.12 * pitch]
    const slant = along.clone().multiplyScalar(s * 0.6)
    model.flat([side.at(u, tip + rise, front), side.at(edge, low + rise, front), side.at(edge, low + rise, meets(low + rise)), side.at(u, tip + rise, meets(tip + rise))], slant.clone().setY(1), tiles, half > 0.5 ? model.tiles(slant.x, slant.z) : undefined)
    model.flat([side.at(u, tip, front), side.at(edge, low, front), side.at(edge, low, meets(low)), side.at(u, tip, meets(tip))], slant.clone().negate().setY(-1), color)
    model.beam(side.at(u, tip, front - 0.01), side.at(edge, low, front - 0.01), 0.04, 0.08, color, outwards)
    model.beam(side.at(edge, low + 0.01, front), side.at(edge, low + 0.01, meets(low)), 0.04, 0.06, color)
  }
  model.beam(side.at(u, tip + 0.06, front + 0.01), side.at(u, tip + 0.06, meets(tip + 0.06)), 0.08, 0.05, tiles.clone().multiplyScalar(1.08))
}

/** A building on its plot. */
export class Site {
  readonly plot: Plot
  /** The corners of the walls, all the way around. */
  readonly corners: Point[]

  constructor(plot: Plot) {
    this.plot = plot
    this.corners = outlineOf(plot.walls)
  }

  /** A point of the building in the world. */
  point(x: number, y: number, z: number) {
    const [cx, cz] = toWorld(this.plot.centre)
    return V(x, y, z).applyAxisAngle(UP, -THREE.MathUtils.degToRad(this.plot.turn)).add(V(cx, 0, cz))
  }

  /** A direction of the building in the world. */
  heading(x: number, z: number) {
    return V(x, 0, z).applyAxisAngle(UP, -THREE.MathUtils.degToRad(this.plot.turn))
  }

  /** The turn that makes something flat face a direction of the building. */
  facing(x: number, z: number) {
    const out = this.heading(x, z)
    return Math.atan2(out.x, out.z)
  }

  /** The side from one corner to the next. The corners go around with the building on their right on the map. */
  side(model: Model, i: number, seed: number) {
    const { corners } = this
    const n = corners.length
    const [before, from, to, after] = [corners[(i + n - 1) % n], corners[i], corners[(i + 1) % n], corners[(i + 2) % n]]
    const turns = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
    const length = Math.hypot(dx, dz)
    return new Side(model, from, to, [dz / length, -dx / length], seed, [turns(before, from, to), turns(from, to, after)])
  }

  /** Working out a roof takes a while, and its height is asked for many times over. */
  private readonly plans = new Map<Roof, RoofPlan>()

  private plan(roof: Roof) {
    const known = this.plans.get(roof)
    if (known) return known
    const { edge, slope, into } = roof
    const outline = edge.map(([x, z]) => {
      const p = this.point(x, 0, z)
      return new THREE.Vector2(p.x, -p.z)
    })
    if (THREE.ShapeUtils.isClockWise(outline)) outline.reverse()
    const plan: RoofPlan = { ...roofPlan(outline), slope }
    if (into) {
      const way = this.heading(...into)
      const along = new THREE.Vector2(way.x, -way.z).normalize()
      // The side furthest that way.
      const reach = outline.map((p, i) => p.clone().add(outline[(i + 1) % outline.length]).dot(along))
      plan.open = reach.indexOf(Math.max(...reach))
    }
    this.plans.set(roof, plan)
    return plan
  }

  /** Height of one roof over a spot of the building. */
  heightAt(roof: Roof, x: number, z: number) {
    const p = this.point(x, 0, z)
    return roof.eaves + roofRise(this.plan(roof), new THREE.Vector2(p.x, -p.z))
  }

  /** Height of the roofs over a point on the map. */
  top(roofs: Roof[], at: MapPoint) {
    const [x, z] = toWorld(at)
    return Math.max(...roofs.map((roof) => roof.eaves + roofRise(this.plan(roof), new THREE.Vector2(x, -z)))) + 0.2
  }

  /** Puts the walls in their place, and the roofs on them. `id` is what the shader highlights the building by. */
  finish(model: Model, roofs: Roof[], tiles: THREE.Color, id: number) {
    const parts = [model.build(...toWorld(this.plot.centre)), ...roofs.map((roof) => createRoof(this.plan(roof), roof.eaves, { tiles: roof.tiles ?? tiles, id }))]
    const whole = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    return whole
  }
}

/** Corners in world units, from walls as `square` takes them. They go around clockwise as seen on the map. */
export function outlineOf(walls: number[]): Point[] {
  const corners = square([0, 0], 0, walls).map(([x, y]): Point => [x * SCALE, y * SCALE])
  const area = corners.reduce((sum, [x, z], i) => {
    const [nx, nz] = corners[(i + 1) % corners.length]
    return sum + x * nz - nx * z
  }, 0)
  return area < 0 ? corners.reverse() : corners
}

/** An outline moved outwards, for the eaves over its walls. */
export const eavesAround = (corners: Point[], overhang: number): Point[] => widen(corners, corners.map(() => overhang))

/** Whether two places are the same, give or take the last decimals. */
export const same = (a: number, b: number) => Math.abs(a - b) < 0.01

/** Boards along the eaves of a roof and under them. */
export function boards(model: Model, { edge, eaves }: Roof, color = PAINT.boards, high = 0.15) {
  model.slab(edge, eaves - 0.09 - high, eaves - 0.09, color)
  model.level(edge, eaves - 0.09 - high, 'below', color)
}

/** A roof that slopes one way, from its high edge down to its low one, with deep white beams along the other three sides. */
export function shed(model: Model, high: [Point, Point], low: [Point, Point], [top, bottom]: [number, number], tiles: THREE.Color) {
  const [thick, over] = [0.17, 0.05]
  const down = V(low[0][0] - high[0][0], 0, low[0][1] - high[0][1]).normalize()
  const along = V(high[1][0] - high[0][0], 0, high[1][1] - high[0][1]).normalize()
  const upper = (i: number, lift: number) => V(high[i][0], top + lift, high[i][1])
  const lower = (i: number, lift: number) => V(low[i][0], bottom + lift, low[i][1])
  const face = (lift: number) => [upper(0, lift), lower(0, lift), lower(1, lift), upper(1, lift)]
  model.flat(face(over), UP, tiles, model.tiles(down.x, down.z))
  model.flat(face(-thick + 0.03), V(0, -1, 0), PAINT.timber)
  for (const i of [0, 1]) {
    model.beam(upper(i, -thick / 2), lower(i, -thick / 2).addScaledVector(down, 0.03), 0.07, thick, PAINT.white)
    // A row of tiles on top.
    model.beam(upper(i, over), lower(i, over).addScaledVector(down, 0.03), 0.11, 0.07, tiles)
  }
  const past = (i: number, lift: number, by: number) => lower(i, lift).addScaledVector(along, i === 0 ? -by : by)
  model.beam(past(0, -thick / 2, 0.035), past(1, -thick / 2, 0.035), 0.07, thick, PAINT.white)
  model.beam(past(0, over - 0.01, 0.05), past(1, over - 0.01, 0.05), 0.09, 0.07, tiles.clone().multiplyScalar(0.8))
  model.beam(upper(0, -thick / 2), upper(1, -thick / 2), 0.07, thick, PAINT.timber)
}

/** Lettering on a wall: the middle of it, the room there is for it, and the turn that makes it face outwards. */
export type Sign = {
  at: THREE.Vector3
  wide: number
  high: number
  turn: number
  /** How much light its letters give of their own, for those that stand in the shade and off a wall. */
  glow?: number
  ink: string
  lines: Line[]
  /** With the round mark of the university beside it. */
  seal?: boolean
}

/** A line of text: its height and its middle, both as shares of the room. */
export type Line = { text: string; size: number; y: number; x?: number }
