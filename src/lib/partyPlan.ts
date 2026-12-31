import * as THREE from 'three'
import { LANDMARKS, TRACK } from '../data/campus'
import { partyTheme, type PartyThemeId, type RoadSpot } from '../data/parties'
import { createAddedHouse } from './addedHouse'
import type { AddedPlot } from './addedPlots'
import { bridgeHeight } from './bridges'
import { createBuildingModel } from './buildingGeometry'
import type { ChibiMove } from './chibiLooks'
import { blocksDoor } from './entrances'
import { roadFences } from './fences'
import { roadLift } from './footing'
import { sampleGround } from './groundField'
import { PIECES, STALL_STEP, type PieceId } from './partyKit'
import { MOODS, lapOf, moodMove, standing, walkers, type Guest } from './partyPeople'
import type { Point3 } from './parts'
import { BUILDINGS } from './plainBuildings'
import { campusPlanting } from './planting'
import { roadCalled, stretchOf } from './roadStretch'
import { SCALE, mulberry32, pointInPolygon, toMap, toWorld } from './space'
import { freeGround, pointsOn, runsFor, sidesOf, type Run, type Spot } from './wallRuns'

/*
 * Lays out a party at a building or along a road: which pieces of the kit stand where, and in what colour. It is worked out
 * from the outline of the building, measured off its model, or from the course of the road, so any of them can have any
 * party. The same place always gets the same party. In world units.
 */

/** `plot` is that of a building which was added in the dashboard, and has no shape in the code. `at` is its spot. */
export type BuildingSpot = { building: string; at?: [number, number]; plot?: AddedPlot | null }
export type PartySpot = RoadSpot | BuildingSpot
export type PartyCopies = Map<PieceId, { matrix: THREE.Matrix4; color: THREE.Color }[]>
export type Floor = { x: number; z: number; turn: number; wide: number; deep: number }
export type PartyPlan = {
  copies: PartyCopies
  /** The boys and girls who came. */
  guests: Guest[]
  /** What the character cannot pass, by its middle and radius. */
  solids: { x: number; z: number; radius: number }[]
  /** Ground that its centrepiece covers, where no grass can grow: the middle, which way it is turned, and half its width and depth. */
  floors: Floor[]
  /** Middle of the party on the ground, and how far it reaches from there. */
  centre: Spot
  reach: number
  /** Where its centrepiece stands. */
  stage: Spot
}

/** What the garlands carry, what stands about, what is let up into the air, and how many people come, per unit of length. */
type Recipe = { garland: PieceId[]; about: Item[]; air: 'balloon' | 'lantern' | null; crowd: number }
type Item = 'balloons' | 'gifts' | 'stall' | 'table' | 'cane' | 'speaker' | 'lamp' | 'cap'

const RECIPES: Record<PartyThemeId, Recipe> = {
  birthday: { garland: ['flag'], about: ['balloons', 'gifts', 'table'], air: 'balloon', crowd: 0.7 },
  concert: { garland: ['bulb'], about: ['speaker', 'balloons'], air: null, crowd: 1.7 },
  lanterns: { garland: ['bulb'], about: ['lamp', 'table', 'lamp'], air: 'lantern', crowd: 0.7 },
  christmas: { garland: ['bulb', 'flag'], about: ['cane', 'gifts'], air: null, crowd: 0.7 },
  market: { garland: ['bulb'], about: ['stall', 'table', 'stall'], air: null, crowd: 1.1 },
  graduation: { garland: ['flag'], about: ['balloons', 'cap'], air: 'balloon', crowd: 1 },
}

/** Between two things on a garland. */
const PITCH = { flag: 0.3, bulb: 0.34 } as const
/** Pieces of string in a garland. */
const LINKS = 5
/** Between two pairs of poles along a road, and how high they are. */
const POLES = 2.7
const POLE = 1.6
/** The most people at one party. */
const CROWD = 90
/** Ground that the middle of a party needs around it, and what is tried where there is less. */
const PLAZA = [1.9, 1.3, 0.9]
/** Half the width and half the depth of the centrepieces that need ground of their own, at full size. Along a road they stand beside it, and the other two hang over it. */
const ASIDE: Partial<Record<PartyThemeId, [wide: number, deep: number]>> = { concert: [2.06, 1.08], birthday: [1.1, 1.1], christmas: [1.6, 1.6], graduation: [1, 1] }
/** Sizes to try there, how far from the middle of the party it may be, and how far back from the road. */
const ASIDE_SIZES = [0.8, 0.7, 0.6, 0.5, 0.42]
const ASIDE_OFF = 8
const ASIDE_BACK = [0, 0.4, 0.8, 1.2]
/** How high the middle of what hangs over a road is, for everybody to go through below. */
const OVER = 1.75
/** Room between two people. */
const ELBOW = 0.42
const CORD = '#ffffff'

const seedOf = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) | 0, 7)

/** Collects copies of the pieces. */
class Layout {
  readonly copies: PartyCopies = new Map()
  readonly solids: PartyPlan['solids'] = []
  readonly floors: Floor[] = []
  readonly guests: Guest[] = []
  readonly random: () => number
  private readonly colors: THREE.Color[]
  private readonly dummy = new THREE.Object3D()
  private turnOf = 0

  constructor(colors: string[], seed: number) {
    this.colors = colors.map((color) => new THREE.Color(color))
    this.random = mulberry32(seed)
  }

  /** The colours of the party by turns. */
  next() {
    return this.colors[this.turnOf++ % this.colors.length]
  }

  put(piece: PieceId, at: Point3, turn = 0, size: number | Point3 = 1, color: THREE.ColorRepresentation = CORD, tilt = 0) {
    const { dummy } = this
    dummy.position.set(...at)
    dummy.rotation.set(0, turn, tilt, 'YXZ')
    if (typeof size === 'number') dummy.scale.setScalar(size)
    else dummy.scale.set(...size)
    dummy.updateMatrix()
    const list = this.copies.get(piece) ?? []
    list.push({ matrix: dummy.matrix.clone(), color: new THREE.Color(color) })
    this.copies.set(piece, list)
    const { solid } = PIECES[piece]
    if (!solid || at[1] >= 0.6) return
    const [wide, deep, thick] = typeof size === 'number' ? [size, size, size] : [size[0], size[2], 1]
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    for (const [x, z, radius] of typeof solid === 'number' ? [[0, 0, solid]] : solid) {
      this.solids.push({ x: at[0] + cos * x * wide + sin * z * deep, z: at[2] - sin * x * wide + cos * z * deep, radius: radius * thick })
    }
  }

  /** A string that sags between two points, with flags or bulbs on it. */
  garland(from: Point3, to: Point3, carries: PieceId[], sag = 0.24) {
    const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
    const flat = Math.hypot(dx, dz)
    if (flat < 0.2) return
    const at = (t: number): Point3 => [from[0] + dx * t, from[1] + dy * t - sag * 4 * t * (1 - t), from[2] + dz * t]
    const turn = Math.atan2(-dz, dx)
    for (let i = 0; i < LINKS; i++) {
      const [a, b] = [at(i / LINKS), at((i + 1) / LINKS)]
      const run = flat / LINKS
      const long = Math.hypot(run, b[1] - a[1])
      this.put('cord', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], turn, [long, 1, 1], CORD, Math.atan2(b[1] - a[1], run))
    }
    const pitch = carries.includes('bulb') ? PITCH.bulb : PITCH.flag
    const count = Math.max(1, Math.floor(flat / pitch))
    for (let i = 0; i < count; i++) this.put(carries[i % carries.length], at((i + 0.5) / count), turn, 1, this.next())
  }

  /** Somebody on the ground, or on something that is `on` so high, where they stay whoever comes. */
  person([x, z]: Spot, y: number, turn: number, move: ChibiMove, on = 0) {
    const down = move === 'Sit' || move === 'Lie' || move === 'Tummy'
    this.guests.push(standing(this.random, [x, y + (on || roadLift(x, z)), z], turn, move, down || on > 0))
    if (down) this.solids.push({ x, z, radius: 0.2 })
  }

  /** Two or three who sit in the grass around a spot, or lie there. */
  rest([x, z]: Spot) {
    const { random } = this
    const count = random() < 0.4 ? 3 : 2
    const first = random() * Math.PI * 2
    if (random() < 0.35) {
      // Side by side, looking up at the sky or into the grass.
      const move = random() < 0.5 ? 'Lie' : 'Tummy'
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 0.46
        this.person([x + Math.cos(first) * off, z - Math.sin(first) * off], 0, first, move)
      }
      return
    }
    for (let i = 0; i < count; i++) {
      const a = first + (i / count) * Math.PI * 2
      this.person([x + Math.sin(a) * 0.4, z + Math.cos(a) * 0.4], 0, a + Math.PI, 'Sit')
    }
  }

  bunch([x, y, z]: Point3) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const wide = i === 0 ? 0 : 0.15
      this.put('balloon', [x + Math.cos(a) * wide, y, z + Math.sin(a) * wide], a, [0.95, 0.95 + this.random() * 0.45, 0.95], this.next())
    }
  }

  /** Something that stands at the side, facing `turn`. `open` says whether somebody can stand at a spot in front of it. */
  item(item: Item, [x, z]: Spot, y: number, turn: number, open: (at: Spot) => boolean) {
    const { random } = this
    /** A spot beside it: to its left, and to its front. */
    const by = (side: number, front: number): Point3 => [x + Math.cos(turn) * side + Math.sin(turn) * front, y, z - Math.sin(turn) * side + Math.cos(turn) * front]
    if (item === 'balloons') {
      this.bunch([x, y, z])
      this.put('gift', [x, y, z], turn, 0.5, this.next())
    } else if (item === 'gifts') {
      this.put('gift', by(-0.2, 0), turn + 0.3, 1.1, this.next())
      this.put('gift', by(0.2, 0.06), turn - 0.4, 0.85, this.next())
      const [gx, , gz] = by(-0.12, 0)
      this.put('gift', [gx, y + 0.35, gz], turn + 1, 0.62, this.next())
    } else if (item === 'stall') {
      this.put('stall', [x, y, z], turn)
      this.put('awning', [x, y, z], turn, 1, this.next())
      // On a step, to look over the counter.
      this.person([by(0, -0.24)[0], by(0, -0.24)[2]], y, turn, random() < 0.7 ? 'Idle' : 'Dance', STALL_STEP)
      // And those who buy something.
      for (const side of [-0.27, 0.27]) {
        const [cx, , cz] = by(side, 0.72)
        if (random() < 0.6 && open([cx, cz])) this.person([cx, cz], y, turn + Math.PI, 'Idle')
      }
      for (const side of [-0.4, 0.4]) {
        const [bx, , bz] = by(side, 0.3)
        this.put('bulb', [bx, y + 0.94, bz], turn, 1.2, '#ffd58a')
      }
    } else if (item === 'table') this.put('table', [x, y, z], random() * 3, 1, this.next())
    else if (item === 'cane') {
      this.put('cane', by(-0.14, 0), turn, 1.15)
      this.put('cane', by(0.14, 0), turn + Math.PI, 1.15)
    } else if (item === 'speaker') this.put('speaker', [x, y, z], turn)
    else if (item === 'cap') {
      this.put('drum', [x, y, z], 0, [0.3, 0.4, 0.3], this.next())
      this.put('cap', [x, y + 0.4, z], turn + 0.4, 0.5)
    } else if (item === 'lamp') {
      this.put('pole', [x, y, z], 0, [1, 1.15, 1], '#7a5236')
      this.put('globe', [x, y + 1.34, z], 0, 3.2, '#ffb85c')
    }
  }

  /**
   * What everybody comes for. It faces `turn` and takes a circle of 1.9 at full size. Beside a road it comes without its arch, which
   * is over the road there. See `over`.
   */
  centrepiece(theme: PartyThemeId, [x, z]: Spot, y: number, turn: number, size: number, beside = false) {
    this.stage = [x, z]
    const [wide, deep] = ASIDE[theme] ?? [0, 0]
    if (wide) this.floors.push({ x, z, turn, wide: wide * size, deep: deep * size })
    const at = (side: number, up: number, front: number): Point3 => [
      x + (Math.cos(turn) * side + Math.sin(turn) * front) * size,
      y + up * size,
      z + (-Math.sin(turn) * side + Math.cos(turn) * front) * size,
    ]
    const flat = (side: number, front: number): Spot => [at(side, 0, front)[0], at(side, 0, front)[2]]
    const arch = (radius: number, front: number, count = 23) => {
      for (let i = 0; i < count; i++) {
        const a = (i / (count - 1)) * Math.PI
        const fat = 0.17 + (i % 3) * 0.03
        this.put('ball', at(Math.cos(a) * radius, 0.12 + Math.sin(a) * radius * 1.15, front + (i % 2 ? 0.07 : -0.07)), 0, fat * size, this.next())
      }
    }
    if (theme === 'concert') {
      this.put('stage', at(0, 0, 0), turn, size)
      this.put('screen', at(0, 0, 0), turn, size, this.next())
      for (const side of [-1.78, 1.78]) for (const up of [0, 0.92]) this.put('speaker', at(side, up, 0.4), turn, size)
      for (let i = 0; i < 5; i++) this.put('globe', at((i - 2) * 0.56, 2.14, 0.78), turn, 2.4 * size, this.next())
      for (const [side, front] of [[-0.75, 0.3], [0, 0.32], [0.75, 0.3]]) this.person(flat(side, front), y, turn, 'Dance', 0.38 * size)
    } else if (theme === 'birthday') {
      this.put('drum', at(0, 0, 0), 0, [1.05 * size, 0.24 * size, 1.05 * size], this.next())
      this.put('cake', at(0, 0.24, 0), turn, size)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        this.put('bulb', at(Math.cos(a) * 0.2, 1.75, -Math.sin(a) * 0.2), 0, 1.3 * size, '#ffc65c')
      }
      if (!beside) arch(1.7, -0.6)
    } else if (theme === 'christmas') {
      this.put('drum', at(0, 0, 0), 0, [1.1 * size, 0.1 * size, 1.1 * size], '#f2ede1')
      this.put('tree', at(0, 0.1, 0), turn, 1.35 * size)
      this.put('star', at(0, 3.72, 0), turn, 1.3 * size, '#ffd46b')
      for (let i = 0; i < 40; i++) {
        const up = i / 40
        const a = i * 0.72
        const wide = (1.2 * (1 - up) + 0.12) * 1.02
        this.put('bulb', at(Math.cos(a) * wide, 0.62 + up * 2.8, Math.sin(a) * wide), 0, 1.1 * size, ['#ffd46b', '#ff8a6b', '#9fe0b4'][i % 3])
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.4
        this.put('gift', at(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35), a, (0.8 + this.random() * 0.5) * size, this.next())
      }
    } else if (theme === 'graduation') {
      this.put('carpet', at(0, 0, beside ? 0.3 : 0.6), turn, [1.1 * size, 0.03, (beside ? 1.4 : 2.6) * size], '#a8322c')
      this.put('drum', at(0, 0, -0.5), 0, [0.95 * size, 0.42 * size, 0.95 * size], this.next())
      this.put('cap', at(0, 0.42, -0.5), turn + 0.35, 1.25 * size)
      if (!beside) arch(1.75, 0.1, 25)
    } else if (theme === 'market') {
      // Four stalls back to back.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2
        const way = turn + a
        const spot = at(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95)
        this.put('stall', spot, way, size)
        this.put('awning', spot, way, size, this.next())
      }
      this.put('pole', at(0, 0, 0), 0, [1.4 * size, 2.6 * size, 1.4 * size], '#f4ead8')
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        this.garland(at(0, 2.55, 0), at(Math.cos(a) * 1.75, 1.2, Math.sin(a) * 1.75), ['bulb'], 0.18)
      }
    } else {
      // A frame hung with lanterns, as for Yi Peng.
      for (const side of [-1.5, 1.5]) this.put('pole', at(side, 0, 0), 0, [1.7 * size, 2.3 * size, 1.7 * size], '#8a4a2c')
      for (const up of [2.24, 1.86]) this.put('carpet', at(0, up, 0), turn, [3.4 * size, 0.07 * size, 0.09 * size], '#8a4a2c')
      for (let i = 0; i < 7; i++) this.put('globe', at((i - 3) * 0.46, 1.84 - (i % 2) * 0.24, 0), 0, 3.6 * size, this.next())
      this.put('table', at(-0.8, 0, 0.95), 0, size, this.next())
      this.put('table', at(0.8, 0, 0.95), 1, size, this.next())
    }
  }

  /** What marks the middle of a party on a road that goes `turn`. It stands on both sides and leaves the road free. */
  over(theme: PartyThemeId, [x, z]: Spot, y: number, turn: number, half: number) {
    const at = (side: number, up: number, along = 0): Point3 => [x + Math.cos(turn) * side + Math.sin(turn) * along, y + up, z - Math.sin(turn) * side + Math.cos(turn) * along]
    const foot = half + 0.25
    /** Two posts with beams across. */
    const frame = (color: string, beams: number[]) => {
      for (const side of [-foot, foot]) this.put('pole', at(side, 0), 0, [1.5, OVER, 1.5], color)
      for (const up of beams) this.put('carpet', at(0, up - 0.04), turn, [foot * 2 + 0.2, 0.05, 0.07], color)
    }
    if (theme === 'birthday' || theme === 'graduation') {
      const count = Math.round((foot + OVER) * 10)
      for (let i = 0; i < count; i++) {
        const a = (i / (count - 1)) * Math.PI
        this.put('ball', at(Math.cos(a) * foot, 0.1 + Math.sin(a) * (OVER - 0.2), i % 2 ? 0.05 : -0.05), 0, 0.11 + (i % 3) * 0.02, this.next())
      }
      for (const side of [-foot, foot]) this.solids.push({ x: at(side, 0)[0], z: at(side, 0)[2], radius: 0.12 })
    } else if (theme === 'christmas') {
      // Their hooks reach over the road.
      this.put('cane', at(-foot, 0), turn, 1.7)
      this.put('cane', at(foot, 0), turn + Math.PI, 1.7)
      this.garland(at(-foot + 0.25, 1.56), at(foot - 0.25, 1.56), ['bulb'], 0.04)
      this.put('star', at(0, OVER - 0.12), turn, 1.1, '#ffd46b')
    } else if (theme === 'concert') {
      frame('#8f989c', [OVER, OVER - 0.22])
      for (let i = 0; i < 5; i++) this.put('globe', at(((i - 2) / 2.5) * foot, OVER - 0.26), turn, 1.7, this.next())
    } else if (theme === 'lanterns') {
      frame('#8a4a2c', [OVER, OVER - 0.24])
      for (let i = 0; i < 5; i++) this.put('globe', at(((i - 2) / 2.5) * foot, OVER - 0.28 - (i % 2) * 0.14), 0, 2.2, this.next())
    } else {
      // A roof of lights, from two tall posts to those around.
      const tips = [-foot, foot].map((side) => at(side, 2.5))
      for (const side of [-foot, foot]) this.put('pole', at(side, 0), 0, [1.4, 2.55, 1.4], '#f4ead8')
      this.garland(tips[0], tips[1], ['bulb'], 0.2)
      for (const [i, tip] of tips.entries()) for (const along of [-1.9, 1.9]) this.garland(tip, at(i ? -foot : foot, POLE, along), ['bulb'], 0.16)
    }
  }

  /** Lets lanterns or balloons go over a stretch of ground. */
  release(what: 'balloon' | 'lantern', count: number, over: () => Spot, from: number, high: number) {
    for (let i = 0; i < count; i++) {
      const [x, z] = over()
      const up = from + ((i + this.random()) / count) * high
      this.put(what, [x, up, z], this.random() * 6, (what === 'lantern' ? 1.1 : 1.3) + this.random() * 0.5, this.next())
    }
  }

  private stage: Spot | null = null

  plan(centre: Spot): PartyPlan {
    let reach = 2
    for (const list of this.copies.values()) for (const { matrix } of list) reach = Math.max(reach, Math.hypot(matrix.elements[12] - centre[0], matrix.elements[14] - centre[1]))
    return { copies: this.copies, guests: this.guests, solids: this.solids, floors: this.floors, centre, reach, stage: this.stage ?? centre }
  }
}

/** Trunks, bushes and lamps around a place, as spots to keep clear of. */
function plantsNear([x, z]: Spot, reach: number) {
  const { trees, bushes, props } = campusPlanting()
  return [...trees, ...bushes, ...props].filter((plant) => Math.abs(plant.x - x) < reach && Math.abs(plant.z - z) < reach)
}

/** Whether something is within `room` of any of the spots. */
const near = (spots: { x: number; z: number }[], [x, z]: Spot, room: number) => spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < room)

const RING = Array.from({ length: 8 }, (_, i): Spot => [Math.cos((i / 8) * Math.PI * 2), Math.sin((i / 8) * Math.PI * 2)])

/** The shapes on the map that belong to a building of the code. */
export const footprintsOf = (building: string) => LANDMARKS.find((l) => l.id === building)?.footprints ?? []

/** Outlines of the walls and what stands on them, for a building of the code or one that was added. */
function wallsOf({ building, at, plot }: BuildingSpot): { outlines: Spot[][]; runs: Run[]; own: string[] } {
  if (plot) {
    const model = createAddedHouse({ id: building, name: '', detail: '', use: 'hall', footprints: [], roofColor: '#7d97a0', at: plot.centre }, plot)
    const outline = plot.walls.map((p): Spot => toWorld(p))
    const runs = runsFor(outline, pointsOn(model), [], undefined, () => true)
    model.dispose()
    return { outlines: [outline], runs, own: [] }
  }
  const own = footprintsOf(building)
  const wings = BUILDINGS.filter((b) => own.includes(b.id))
  const outlines: Spot[][] = []
  const runs: Run[] = []
  for (const wing of wings) {
    const model = createBuildingModel(wing.id)
    if (!model) continue
    const outline = wing.points.map((p): Spot => toWorld(p))
    outlines.push(outline)
    // Lights hang from the eaves, so they need no ground, but they stay out of the house next door.
    runs.push(...runsFor(outline, pointsOn(model), own, undefined, (x, z) => !BUILDINGS.some((b) => !own.includes(b.id) && pointInPolygon(...toMap(x, z), b.roofPoints))))
    model.dispose()
  }
  const middle = at ?? (building === 'sport-field' ? TRACK.centre : null)
  if (outlines.length === 0 && middle) {
    // A field, or a spot without a building: the party has the middle of it.
    const [x, z] = toWorld(middle)
    outlines.push([[x - 0.5, z - 0.5], [x + 0.5, z - 0.5], [x + 0.5, z + 0.5], [x - 0.5, z + 0.5]])
  }
  return { outlines, runs, own }
}

function atBuilding(spot: BuildingSpot, theme: PartyThemeId): PartyPlan | null {
  const recipe = RECIPES[theme]
  const layout = new Layout(partyTheme(theme)?.colors ?? [CORD], seedOf(`${spot.building} ${theme}`))
  const { random } = layout
  const { outlines, runs } = wallsOf(spot)
  if (outlines.length === 0) return null
  const all = outlines.flat()
  const [xs, zs] = [all.map(([x]) => x), all.map(([, z]) => z)]
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const centre: Spot = [(west + east) / 2, (north + south) / 2]
  const plants = plantsNear(centre, Math.max(east - west, south - north) / 2 + 7)
  const inside = (x: number, z: number) => outlines.some((outline) => pointInPolygon(x, z, outline))
  /** Whether something with this radius can stand there. */
  const free = ([x, z]: Spot, radius: number, among = false) =>
    [[0, 0] as Spot, ...RING].every(([dx, dz]) => freeGround(x + dx * radius, z + dz * radius, []) && !inside(x + dx * radius, z + dz * radius)) && (among || !near(plants, [x, z], radius + 0.15))

  // Along the eaves.
  const top = Math.max(0, ...runs.map((run) => run.top))
  for (const { side, from, to, off, top: high } of runs) {
    const { a, along, out } = side
    const at = (t: number): Point3 => [a[0] + along[0] * t + out[0] * (off - 0.16), high - 0.06, a[1] + along[1] * t + out[1] * (off - 0.16)]
    const count = Math.max(1, Math.round((to - from) / 2))
    for (let i = 0; i < count; i++) layout.garland(at(from + ((to - from) * i) / count), at(from + ((to - from) * (i + 1)) / count), recipe.garland, 0.26)
    if (recipe.air === 'balloon') for (const t of [from, to]) layout.bunch([at(t)[0] - out[0] * 0.3, high - 0.1, at(t)[2] - out[1] * 0.3])
  }

  // The middle of the party: on open ground, to the south of the building if possible, as that is where people look from.
  const sides = outlines.flatMap(sidesOf)
  const places = (room: number) =>
    sides
      .filter((side) => side.length >= 1 || sides.length <= 4)
      .flatMap((side) => {
        const off = Math.max(0.6, ...runs.filter((run) => run.side.a === side.a).map((run) => run.off)) + room + 0.5
        return [0.5, 0.25, 0.75, 0, 1].flatMap((share) => {
          const t = share * side.length
          const at: Spot = [side.a[0] + side.along[0] * t + side.out[0] * off, side.a[1] + side.along[1] * t + side.out[1] * off]
          if (!free(at, room, true)) return []
          const crowded = plants.filter((plant) => Math.hypot(plant.x - at[0], plant.z - at[1]) < room + 0.3).length
          const score = side.out[1] * 1.2 - side.out[0] * 0.4 + Math.min(side.length, 12) * 0.06 - Math.abs(share - 0.5) * 0.5 - crowded * 0.5
          return [{ at, turn: Math.atan2(side.out[0], side.out[1]), size: room / PLAZA[0], score }]
        })
      })
      .sort((a, b) => b.score - a.score)[0]
  const best = places(PLAZA[0]) ?? places(PLAZA[1]) ?? places(PLAZA[2])
  const taken: { x: number; z: number }[] = []
  if (best) {
    const { at, turn, size } = best
    layout.centrepiece(theme, at, 0, turn, size)
    const reach = PLAZA[0] * size
    for (let i = 0; i < 6; i++) taken.push({ x: at[0] + (i ? RING[i][0] * reach * 0.6 : 0), z: at[1] + (i ? RING[i][1] * reach * 0.6 : 0) })
    const mood = MOODS[theme]
    const crowd = Math.round(26 * recipe.crowd)
    // Some go round it, and some up and down behind the others.
    const round = (d: number, from: number, to: number) => Array.from({ length: 40 }, (_, i): Point3 => [at[0] + Math.sin(from + ((to - from) * i) / 40) * d, 0, at[1] + Math.cos(from + ((to - from) * i) / 40) * d])
    const open = (points: Point3[]) => points.every(([x, , z]) => free([x, z], 0.16))
    const walking = Math.max(3, Math.round(crowd * mood.walking))
    const inner = round(reach + 0.25, turn, turn + Math.PI * 2)
    const ring = open(inner) ? lapOf(inner) : null
    if (ring) layout.guests.push(...walkers(random, ring, Math.min(6, Math.ceil(walking / 2)), theme === 'market' || theme === 'lanterns' ? 'Walk' : 'Run'))
    for (const wide of [1.25, 0.9, 0.55]) {
      const far = reach + 3.5
      const back = [...round(far, turn - wide, turn + wide), ...round(far + 0.5, turn + wide, turn - wide)]
      const lap = open(back) ? lapOf(back) : null
      if (!lap) continue
      layout.guests.push(...walkers(random, lap, walking - (ring ? Math.ceil(walking / 2) : 0), 'Walk'))
      break
    }
    // The others stand in front of it, looking at it.
    for (let i = 0; i < 60 * recipe.crowd && taken.length < 6 + crowd - walking; i++) {
      const a = turn + (random() - 0.5) * 2.4
      // Closest where there is most to see, and clear of those who go round it.
      const d = reach + (ring ? 0.65 : 0) + random() ** 1.5 * 2.5
      const spotHere: Spot = [at[0] + Math.sin(a) * d, at[1] + Math.cos(a) * d]
      if (near(taken.slice(6), spotHere, ELBOW) || !free(spotHere, 0.14)) continue
      taken.push({ x: spotHere[0], z: spotHere[1] })
      layout.person(spotHere, 0, a + Math.PI + (random() - 0.5) * 0.5, moodMove(random, mood))
    }
    // A few have a rest in the grass, further off.
    for (let i = 0, groups = 0; i < 60 && groups < mood.resting; i++) {
      const a = random() * Math.PI * 2
      const d = reach + 4.6 + random() * 3
      const spotHere: Spot = [at[0] + Math.sin(a) * d, at[1] + Math.cos(a) * d]
      if (near(taken, spotHere, 1.5) || !free(spotHere, 0.7) || blocksDoor(toMap(...spotHere), 4)) continue
      taken.push({ x: spotHere[0], z: spotHere[1] })
      layout.rest(spotHere)
      groups += 1
    }
  }

  // Around the walls, clear of the doors.
  let turnOf = 0
  for (const { side, from, to, off } of runs) {
    const count = Math.floor((to - from) / 2.4)
    for (let i = 0; i < count; i++) {
      const t = from + ((i + 0.5) * (to - from)) / count
      const what = recipe.about[turnOf % recipe.about.length]
      const d = off + (what === 'stall' ? 0.75 : 0.6)
      const at: Spot = [side.a[0] + side.along[0] * t + side.out[0] * d, side.a[1] + side.along[1] * t + side.out[1] * d]
      if (!free(at, 0.42) || blocksDoor(toMap(...at), 4) || near(taken, at, 1)) continue
      turnOf += 1
      taken.push({ x: at[0], z: at[1] })
      layout.item(what, at, 0, Math.atan2(side.out[0], side.out[1]), (front) => free(front, 0.14) && !near(taken, front, 0.3))
    }
  }
  if (recipe.air) layout.release(recipe.air, Math.min(36, 12 + Math.round((east - west + south - north) * 0.7)), () => [west - 1 + random() * (east - west + 2), north - 1 + random() * (south - north + 2)], top + 1.4, 5)
  return layout.plan(best && runs.length === 0 ? best.at : centre)
}

type RoadAt = (s: number, d?: number) => { spot: Spot; turn: number; y: number }
/** Where a centrepiece stands beside a road, by what stretch of it, which way it faces, and half its width and depth. */
type Aside = { spot: Spot; s: number; turn: number; size: number; wide: number; deep: number }

/** The best place beside a road for the centrepiece: large, near the middle, close to the road, and seen from the south. */
function asideOf(theme: PartyThemeId, long: number, half: number, at: RoadAt, plants: { x: number; z: number }[]): Aside | null {
  const [wide, deep] = ASIDE[theme] ?? [0, 0]
  if (!wide) return null
  const fences = roadFences().flatMap((fence) => fence.map(({ from, to }) => [toWorld(from), toWorld(to)]))
  const free = ({ spot: [x, z], turn, wide: w, deep: d }: Aside) => {
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    for (let i = -3; i <= 3; i++) {
      for (let j = -2; j <= 2; j++) {
        const [side, front] = [(w * i) / 3, (d * j) / 2]
        const p: Spot = [x + cos * side + sin * front, z - sin * side + cos * front]
        const { road, water, building } = sampleGround(...toMap(...p))
        if (road < 0.05 || water < 0.1 || building < 0.2 || near(plants, p, 0.3)) return false
        if (fences.some(([[ax, az], [bx, bz]]) => {
          const [dx, dz] = [bx - ax, bz - az]
          const t = THREE.MathUtils.clamp(((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
          return Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t) < 0.22
        })) return false
      }
    }
    return !blocksDoor(toMap(x, z), Math.max(w, d) / SCALE)
  }
  const spots: (Aside & { score: number })[] = []
  const most = Math.min(ASIDE_OFF, long / 2 - 1)
  for (const size of ASIDE_SIZES) {
    for (let off = 0; off <= most; off += 0.5) {
      for (const s of off ? [long / 2 - off, long / 2 + off] : [long / 2]) {
        for (const side of [-1, 1]) {
          for (const back of ASIDE_BACK) {
            const { spot, turn: along } = at(s, side * (half + 0.3 + deep * size + back))
            const turn = along + (side * Math.PI) / 2
            spots.push({ spot, s, turn, size, wide: wide * size, deep: deep * size, score: size * 5 - off * 0.3 - back * 0.5 + Math.cos(turn) * 0.5 })
          }
        }
      }
    }
  }
  return spots.sort((a, b) => b.score - a.score).find(free) ?? null
}

function onRoad(spot: RoadSpot, theme: PartyThemeId): PartyPlan | null {
  const road = roadCalled(spot.road)
  const line = stretchOf(spot).map((p): Spot => toWorld(p))
  if (!road || line.length < 2) return null
  const recipe = RECIPES[theme]
  const layout = new Layout(partyTheme(theme)?.colors ?? [CORD], seedOf(`${spot.road} ${spot.at.map(Math.round).join()} ${theme}`))
  const { random } = layout
  const half = (road.width * SCALE) / 2
  const ends = [0]
  for (let i = 1; i < line.length; i++) ends.push(ends[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const long = ends[ends.length - 1]
  /** A spot `s` along the stretch and `d` to its side, and the way the road goes there. */
  const at = (s: number, d = 0): { spot: Spot; turn: number; y: number } => {
    let i = 1
    while (i < line.length - 1 && ends[i] < s) i++
    const [a, b] = [line[i - 1], line[i]]
    const piece = ends[i] - ends[i - 1] || 1
    const [ux, uz] = [(b[0] - a[0]) / piece, (b[1] - a[1]) / piece]
    const t = s - ends[i - 1]
    const [x, z] = [a[0] + ux * t - uz * d, a[1] + uz * t + ux * d]
    return { spot: [x, z], turn: Math.atan2(ux, uz), y: bridgeHeight(a[0] + ux * t, a[1] + uz * t) }
  }
  const centre = at(long / 2).spot
  const plants = plantsNear(centre, long / 2 + 3)
  /** Beside the road, and not on another one that meets it here, in the water or in a house. */
  const beside = ([x, z]: Spot, radius: number) =>
    [[0, 0] as Spot, ...RING].every(([dx, dz]) => {
      const ground = sampleGround(...toMap(x + dx * radius, z + dz * radius))
      return ground.road > -0.12 && ground.water > 0.1 && ground.building > 0.2
    }) && !near(plants, [x, z], radius + 0.2)

  // Poles on both sides, with garlands across and along.
  const pairs = Math.max(1, Math.round((long - 1) / POLES))
  type Tip = Point3 | null
  let before: [Tip, Tip] = [null, null]
  for (let i = 0; i <= pairs; i++) {
    const s = 0.5 + ((long - 1) * i) / pairs
    const tips = [-1, 1].map((side): Tip => {
      const { spot: foot, y } = at(s, side * (half + 0.2))
      const ground = sampleGround(...toMap(...foot))
      if (ground.building < 0.1 || ground.road < -0.02 || (ground.water < 0.05 && y === 0)) return null
      layout.put('pole', [foot[0], y, foot[1]], 0, [1, POLE, 1], '#f4ead8')
      layout.put('ball', [foot[0], y + POLE, foot[1]], 0, 0.075, layout.next())
      return [foot[0], y + POLE - 0.04, foot[1]]
    }) as [Tip, Tip]
    if (tips[0] && tips[1]) layout.garland(tips[0], tips[1], recipe.garland, 0.2)
    for (const side of [0, 1]) {
      const [from, to] = [before[side], tips[side]]
      if (from && to) layout.garland(from, to, recipe.garland, 0.28)
    }
    before = tips
  }

  // Barriers on both sides of the two ends, with the road between them open to whoever comes by.
  for (const s of [0.12, long - 0.12]) {
    for (const side of [-1, 1]) {
      const { spot: foot, turn, y } = at(s, side * (half + 0.34))
      if (y > 0 || beside(foot, 0.12)) layout.put('barrier', [foot[0], y, foot[1]], turn, [0.5, 1, 1])
    }
  }

  // Beside the road and facing it, so that people can go through. Where there is no room at all, there is only what hangs over it.
  const piece = asideOf(theme, long, half, at, plants)
  const heart = piece?.s ?? long / 2
  const middle = at(heart)
  layout.over(theme, middle.spot, middle.y, middle.turn, half)
  if (piece) layout.centrepiece(theme, piece.spot, 0, piece.turn, piece.size, true)
  const [sx, sz] = piece?.spot ?? middle.spot
  /** Left free for it. */
  const kept: { x: number; z: number }[] = piece ? [-1, -0.5, 0, 0.5, 1].map((t) => ({ x: sx + Math.cos(piece.turn) * piece.wide * t, z: sz - Math.sin(piece.turn) * piece.wide * t })) : []
  const room = piece?.deep ?? 0

  // Along both sides, by turns.
  const gap = recipe.about.includes('stall') ? 1.45 : 1.75
  const places = Math.floor((long - 1.6) / gap)
  for (let i = 0; i < places; i++) {
    const s = 0.8 + ((i + 0.5) * (long - 1.6)) / places
    for (const side of [-1, 1]) {
      const what = recipe.about[(i + (side > 0 ? 1 : 0)) % recipe.about.length]
      const { spot: foot, turn } = at(s, side * (half + (what === 'stall' || what === 'table' ? 0.72 : 0.5)))
      if (!beside(foot, what === 'stall' || what === 'table' ? 0.42 : 0.24) || near(kept, foot, room + (what === 'stall' || what === 'table' ? 0.5 : 0.3))) continue
      layout.item(what, foot, 0, turn - (side * Math.PI) / 2, (front) => beside(front, 0.14))
    }
  }

  // People on the road, before and after the middle of it. Those on their way go up it and back down. On a wide
  // road they keep to its edges, with the others between them, and on others they take one half of it each. On a path there
  // is no room to stand about.
  const mood = MOODS[theme]
  const wanted = Math.min(CROWD, Math.round(long * 1.5 * recipe.crowd))
  const edge = half - 0.15
  const kind = half > 0.75 ? 'wide' : half > 0.5 ? 'road' : 'path'
  const people: { x: number; z: number }[] = []
  const halves = [
    { from: 0.55, to: heart - 0.3, hand: 1 },
    { from: heart + 0.3, to: long - 0.55, hand: -1 },
  ].filter(({ from, to }) => to - from > 1.2)
  const walked = halves.reduce((sum, { from, to }) => sum + to - from, 0)
  for (const { from, to, hand } of halves) {
    const up = hand * edge
    const down = kind === 'road' ? hand * (edge - 0.36) : -up
    const share = Math.round((wanted * (to - from)) / walked)
    const walking = kind === 'path' ? share : Math.max(3, Math.round(share * mood.walking))
    // A long ring with round ends.
    const [middleOf, r] = [(up + down) / 2, Math.abs(up - down) / 2]
    const bend = Math.min(r, 0.45)
    const count = Math.ceil((to - from) / 0.3)
    const flat = (d: number, a: number, b: number) => Array.from({ length: count + 1 }, (_, i): [number, number] => [a + ((b - a) * i) / count, d])
    const turned = (s: number, way: number, sign: number) =>
      [0, 0.25, 0.5, 0.75, 1].map((t): [number, number] => [s + way * bend * Math.sin((t * Math.PI) / 2), middleOf + sign * (r - bend + bend * Math.cos((t * Math.PI) / 2))])
    const ring = [
      ...flat(middleOf + r, from + bend, to - bend),
      ...turned(to - bend, 1, 1),
      ...turned(to - bend, 1, -1).reverse(),
      ...flat(middleOf - r, to - bend, from + bend),
      ...turned(from + bend, -1, -1),
      ...turned(from + bend, -1, 1).reverse(),
    ]
    const lap = lapOf(ring.map(([s, d]): Point3 => [at(s, d).spot[0], at(s, d).y, at(s, d).spot[1]]))
    if (lap) layout.guests.push(...walkers(random, lap, walking, 'Walk'))
    if (kind === 'path') continue
    const [low, high] = kind === 'wide' ? [0.4 - edge, edge - 0.4] : [-hand * edge, down - hand * 0.38]
    for (let i = 0, placed = 0; i < share * 4 && placed < share - walking; i++) {
      const { spot: foot, y } = at(from + 0.35 + random() * (to - from - 0.7), low + random() * (high - low))
      if (near(people, foot, ELBOW)) continue
      people.push({ x: foot[0], z: foot[1] })
      placed += 1
      // They look at what everybody came for.
      layout.person(foot, y, Math.atan2(sx - foot[0], sz - foot[1]) + (random() - 0.5) * 1.4, moodMove(random, mood))
    }
  }
  // A few have a rest in the grass, behind the stalls.
  for (let i = 0, groups = 0; i < 60 && groups < mood.resting; i++) {
    const { spot: foot } = at(0.5 + random() * (long - 1), (random() < 0.5 ? -1 : 1) * (half + 1.7 + random() * 1.5))
    if (!beside(foot, 0.7) || near(people, foot, 1.4) || near(layout.solids, foot, 1) || near(kept, foot, room + 0.8)) continue
    people.push({ x: foot[0], z: foot[1] })
    layout.rest(foot)
    groups += 1
  }
  if (recipe.air) layout.release(recipe.air, Math.min(60, Math.round(8 + long * 0.8)), () => at(random() * long, (random() * 2 - 1) * (half + 1)).spot, POLE + 1.2, 4)
  return layout.plan(centre)
}

/** The whole party, or null where there is no such place. */
export const planParty = (spot: PartySpot, theme: PartyThemeId): PartyPlan | null => ('road' in spot ? onRoad(spot, theme) : atBuilding(spot, theme))

/** What there is to draw at some parties. */
export type PartyScene = { copies: PartyCopies; guests: Guest[] }

/** Several parties as one, so that each piece is drawn once for all of them. */
export function joinPlans(plans: PartyPlan[]): PartyScene {
  const all: PartyCopies = new Map()
  for (const { copies } of plans) for (const [piece, list] of copies) all.set(piece, [...(all.get(piece) ?? []), ...list])
  return { copies: all, guests: plans.flatMap(({ guests }) => guests) }
}
