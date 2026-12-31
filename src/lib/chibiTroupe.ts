import * as THREE from 'three'
import { extentOf } from './chibiExtent'
import { createChibiMaterials, packLook, type ChibiMaterials } from './chibiMaterial'
import { CHIBI_HAIR, CHIBI_TALL, type ChibiLook, type ChibiMove, type ChibiWho } from './chibiLooks'
import { CHIBI_LEVELS, type ChibiLevel, type ChibiModels } from './chibiModel'
import { HANDHELD } from './frameRate'
import { createSoftShade, PATCH } from './softShade'

/** Somebody on the map, now. */
export type ChibiFigure = {
  look: ChibiLook
  at: THREE.Vector3
  /** Which way it faces, in radians from the south, turning to its left. */
  turn: number
  /** Tips it over, once it is turned. Upright without. */
  tilt?: THREE.Quaternion
  /** How high the ground under it is, where it is in the air. */
  ground?: number
  /** How tall it is, in world units. */
  tall: number
  move: ChibiMove
  /** Seconds into the move, which goes round and round. */
  time: number
  /** Another move that it is on its way from or to, and how much of that there is. */
  other?: { move: ChibiMove; time: number; share: number }
}

type Most = { near: number; middle: number }
/** The most that are drawn in full, and with half of the detail. The rest are much simpler. */
const MOST: Most = HANDHELD ? { near: 2, middle: 8 } : { near: 6, middle: 36 }
/** How many pixels of the page one has to be high for that. */
const HIGH = HANDHELD ? { near: 170, middle: 70 } : { near: 130, middle: 44 }
/** One that is lower than this in the picture, in pixels of the page, is only roughed out. */
const SPECK = 16
/** It keeps its level until it is this much smaller, so that nobody flickers between two. */
const HOLD = 0.85
/** Room for a shadow to fall into the picture from outside it, in world units. */
const SHADOW_ROOM = 2.5

const WHO: ChibiWho[] = ['boy', 'girl']

/** The soft shade under one reaches this far beyond where it touches the ground, and lies this high, in units of the model. */
const SHADE = { beyond: 2.3, high: 0.25 }
/** It is gone once one is this many times its own height up in the air. */
const SHADE_GONE = 1.5

const UP = new THREE.Vector3(0, 1, 0)

type Slot = { mesh: THREE.InstancedMesh; /** The ink line around them, for those who are large enough. */ ink: THREE.InstancedMesh | null; seen: number; casting: number }

/** Draws a number of figures, each with as much detail as it is large in the picture. */
export class ChibiTroupe {
  readonly group = new THREE.Group()
  /** The soft shade under them. */
  readonly shade: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private readonly models: ChibiModels
  private readonly materials: Record<ChibiWho, ChibiMaterials>
  private readonly slots = new Map<string, Slot>()
  private readonly levels: ChibiLevel[]
  private readonly most: Most
  private casts = true
  private readonly spare = new THREE.Vector3()
  private readonly stance = new THREE.Matrix4()
  private readonly way = new THREE.Quaternion()
  private readonly scale = new THREE.Vector3()

  /**
   * `looks` are those of everybody it will ever draw, so that room is set aside for them: by who they are and by their
   * hair, as nothing else about them takes any.
   */
  constructor(models: ChibiModels, looks: Pick<ChibiLook, 'who' | 'hair'>[], most = MOST) {
    this.models = models
    this.most = most
    this.materials = { boy: createChibiMaterials(models.boy), girl: createChibiMaterials(models.girl) }
    this.levels = looks.map(() => 'far')
    this.shade = new THREE.InstancedMesh(PATCH, createSoftShade(), looks.length)
    this.shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.shade.frustumCulled = false
    this.group.add(this.shade)
    for (const who of WHO) {
      for (let hair = 0; hair < CHIBI_HAIR; hair++) {
        const count = looks.filter((look) => look.who === who && look.hair === hair).length
        if (count) for (const level of CHIBI_LEVELS) this.add(who, hair, level, level === 'near' || level === 'middle' ? Math.min(count, most[level]) : count)
      }
    }
  }

  private add(who: ChibiWho, hair: number, level: ChibiLevel, count: number) {
    const { skin, ink, shadow } = this.materials[who]
    const mesh = new THREE.InstancedMesh(this.models[who].shapes[level][hair], skin, count)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    mesh.customDepthMaterial = shadow
    mesh.receiveShadow = true
    // Those in the picture are picked one by one, and nobody asks how large the whole lot is.
    mesh.frustumCulled = false
    mesh.boundingSphere = new THREE.Sphere()
    // All shadows are of the simplest shape, which holds everybody: first those drawn with it, then the others.
    const slot: Slot = { mesh, ink: null, seen: 0, casting: 0 }
    mesh.castShadow = level === 'far'
    mesh.onBeforeRender = () => {
      mesh.count = slot.seen
    }
    mesh.onBeforeShadow = () => {
      mesh.count = slot.casting
    }
    this.slots.set(`${who} ${hair} ${level}`, slot)
    this.group.add(mesh)
    if (level !== 'near') return
    const line = new THREE.InstancedMesh(mesh.geometry, ink, count)
    line.instanceMatrix = mesh.instanceMatrix
    line.instanceColor = mesh.instanceColor
    line.frustumCulled = false
    line.boundingSphere = mesh.boundingSphere
    line.onBeforeRender = () => {
      line.count = slot.seen
    }
    slot.ink = line
    this.group.add(line)
  }

  private column({ who }: ChibiLook, name: ChibiMove, time: number) {
    const { start, frames, seconds } = this.models[who].moves[name]
    const laps = time / seconds
    return start + (laps - Math.floor(laps)) * frames
  }

  private put(slot: Slot, place: number, { look, at, turn, tilt, tall, move, time, other }: ChibiFigure) {
    const size = tall / CHIBI_TALL
    const [sin, cos] = [Math.sin(turn) * size, Math.cos(turn) * size]
    const { array } = slot.mesh.instanceMatrix
    const i = place * 16
    array.fill(0, i, i + 16)
    array[i] = cos
    array[i + 2] = -sin
    array[i + 5] = size
    array[i + 8] = sin
    array[i + 10] = cos
    array[i + 12] = at.x
    array[i + 13] = at.y
    array[i + 14] = at.z
    array[i + 15] = 1
    if (tilt) this.stance.compose(at, this.way.setFromAxisAngle(UP, turn).premultiply(tilt), this.scale.setScalar(size)).toArray(array, i)
    const share = other?.share ?? 0
    slot.mesh.instanceColor?.setXYZ(
      place,
      this.column(look, move, time),
      share && other ? this.column(look, other.move, other.time) : 0,
      packLook(look.colors, look.face, look.extra, share),
    )
  }

  /** Lays the soft shade right where one touches the ground: under both feet, or all along it. */
  private shadeUnder(place: number, { look, at, turn, ground = at.y, tall, move, other }: ChibiFigure) {
    const { spare, scale } = this
    const model = this.models[look.who]
    const { touch } = extentOf(model, look.hair, move)
    touch.getCenter(spare)
    touch.getSize(scale)
    if (other) {
      const { touch: before } = extentOf(model, look.hair, other.move)
      spare.lerp(before.getCenter(new THREE.Vector3()), other.share)
      scale.lerp(before.getSize(new THREE.Vector3()), other.share)
    }
    const size = tall / CHIBI_TALL
    const near = Math.max(0, 1 - (at.y - ground) / (SHADE_GONE * tall))
    spare.setY(SHADE.high).multiplyScalar(size).applyAxisAngle(UP, turn)
    spare.set(at.x + spare.x, ground + spare.y, at.z + spare.z)
    scale.set((scale.x + 2 * SHADE.beyond) * size * near, 1, (scale.z + 2 * SHADE.beyond) * size * near)
    this.shade.setMatrixAt(place, this.stance.compose(spare, this.way.setFromAxisAngle(UP, turn), scale))
  }

  /** Whether they cast shadows, besides the soft shade under them. Two more drawings of each are a lot for a dot. */
  cast(on: boolean) {
    this.casts = on
    for (const [key, { mesh }] of this.slots) mesh.castShadow = on && key.endsWith(' far')
  }

  /**
   * Draws them as they are now. They have to come in the order their looks were given in. `sees` tells whether something is
   * in the picture, and `high` is the height of that picture in pixels of the page. With `keen` they get the detail of
   * someone that many times as large.
   */
  show(figures: ChibiFigure[], camera: THREE.PerspectiveCamera, high: number, sees: (at: THREE.Vector3, radius: number) => boolean, keen = 1) {
    for (const slot of this.slots.values()) slot.seen = slot.casting = 0
    const scale = high / (2 * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2))
    const { spare } = this
    const seen: { i: number; pixels: number }[] = []
    const beside: number[] = []
    for (const [i, { at, tall }] of figures.entries()) {
      spare.set(at.x, at.y + tall / 2, at.z)
      if (sees(spare, tall)) seen.push({ i, pixels: (tall * scale) / Math.max(0.1, camera.position.distanceTo(spare)) })
      else if (sees(spare, SHADOW_ROOM)) beside.push(i)
    }
    this.shade.count = seen.length
    this.shade.visible = seen.length > 0
    for (const [place, { i }] of seen.entries()) this.shadeUnder(place, figures[i])
    this.shade.instanceMatrix.needsUpdate = true
    // The largest ones first, as there is not room for all.
    seen.sort((a, b) => b.pixels - a.pixels)
    const left = { ...this.most }
    const simple: number[] = []
    for (const { i, pixels } of seen) {
      const { look } = figures[i]
      const before = this.levels[i]
      const level = (['near', 'middle'] as const).find((l) => {
        const slot = this.slots.get(`${look.who} ${look.hair} ${l}`)
        const kept = before === l || (l === 'middle' && before === 'near')
        return left[l] > 0 && slot && slot.seen < slot.mesh.instanceMatrix.count && pixels * keen > HIGH[l] * (kept ? HOLD : 1)
      }) ?? (pixels > SPECK * (before === 'speck' ? 1 : HOLD) ? 'far' : 'speck')
      this.levels[i] = level
      if (level === 'near' || level === 'middle') left[level] -= 1
      const slot = this.slots.get(`${look.who} ${look.hair} ${level}`)
      if (slot) this.put(slot, slot.seen++, figures[i])
      if (level !== 'far') simple.push(i)
    }
    for (const slot of this.slots.values()) slot.casting = slot.seen
    for (const i of this.casts ? [...simple, ...beside] : []) {
      const { look } = figures[i]
      const slot = this.slots.get(`${look.who} ${look.hair} far`)
      if (slot) this.put(slot, slot.casting++, figures[i])
    }
    for (const { mesh, ink, seen: drawn, casting } of this.slots.values()) {
      mesh.visible = casting > 0
      if (ink) ink.visible = drawn > 0
      if (!casting) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  dispose() {
    for (const { mesh, ink } of this.slots.values()) {
      mesh.dispose()
      ink?.dispose()
    }
    this.shade.material.map?.dispose()
    this.shade.material.dispose()
    this.shade.dispose()
    for (const { skin, ink, shadow } of Object.values(this.materials)) {
      skin.dispose()
      ink.dispose()
      shadow.dispose()
    }
  }
}
