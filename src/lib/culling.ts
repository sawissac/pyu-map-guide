import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { WORLD_D, WORLD_W } from './space'
import { sortByWidth, trimFor, type Trimmed } from './trim'

/*
 * Leaves out what the camera cannot see. Three.js skips meshes outside the picture by itself, but cannot skip part of a
 * merged or instanced mesh, and still draws everything into the shadow maps. Here each thing is judged on its own. Those
 * outside the picture only go into the shadow maps, and only if their shadow may fall into it.
 */

/** Extra room around the picture, in world units, so that small camera moves need no new sorting. */
const SPARE = 5
/**
 * The same while the camera moves, as a share of the picture's height. Each sorting sends whole lists to the graphics
 * card, and as the camera draws back something new comes in with every frame, so one sorting has to last for many.
 */
const SPARE_MOVING = 0.3
/** Seconds after its last move that the camera is at rest. */
const RESTS_AFTER = 0.25
/** Seconds between looks for things that can be left out. What comes into view is always added at once. */
const TIDY_EVERY = 0.5

export type Culled = {
  /** Room each thing takes. */
  boxes: THREE.Box3[]
  /** Height of the tallest one, for the length of its shadow. */
  height: number
  /** Whether its thin parts are left out from afar, by the culler's `trim`. */
  trims?: boolean
  /** Gets, for each thing, whether it is in the picture, and whether to draw its shadow. */
  show: (seen: boolean[], casting: boolean[]) => void
}

type Entry = Culled & { seen: boolean[]; casting: boolean[] }

const frustum = new THREE.Frustum()
const matrix = new THREE.Matrix4()
const corner = new THREE.Vector3()
const shadow = new THREE.Vector3()
const NO_SHADOW = new THREE.Vector3()

/** Whether a box, or any place it passes when moved along `sweep`, comes within `margin` of the picture. */
function inView({ min, max }: THREE.Box3, margin: number, sweep: THREE.Vector3) {
  return frustum.planes.every((plane) => {
    const { normal } = plane
    corner.set(normal.x > 0 ? max.x : min.x, normal.y > 0 ? max.y : min.y, normal.z > 0 ? max.z : min.z)
    return plane.distanceToPoint(corner) + Math.max(0, normal.dot(sweep)) > -margin
  })
}

const around = new THREE.Sphere()
const sight = new THREE.Frustum()

/**
 * A test for whether something that moves is in the picture now, within `radius` of `at`, so that only what is seen
 * gets animated. It holds until the next call.
 */
export function sightOf(camera: THREE.Camera) {
  camera.updateMatrixWorld()
  sight.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  return (at: THREE.Vector3, radius: number) => sight.intersectsSphere(around.set(at, radius))
}

export class Culler {
  private readonly entries = new Set<Entry>()
  private tidied = 0
  /** What the camera saw last, and when that changed. */
  private readonly sight = new THREE.Matrix4()
  private moved = 0
  /** Height of the area in the picture, in world units. Small when zoomed in, and 0 while everything is drawn. */
  span = 0
  /** How many times as fine as the screen the picture may come out, for which small things need more detail. */
  finer = 1
  /** Which of the TRIMS to draw buildings at. */
  trim = 0

  /** Starts sorting a set of things. Returns a function that stops it. */
  add(culled: Culled) {
    const all = culled.boxes.map(() => true)
    const entry: Entry = { ...culled, seen: all, casting: all }
    this.entries.add(entry)
    entry.show(all, all)
    // Not all of it for longer than one frame.
    this.tidied = -Infinity
    return () => {
      this.entries.delete(entry)
    }
  }

  /**
   * Sorts everything for a new frame. `sun` points from the set to the low sun, and `high` is the height of the picture
   * in pixels. Returns whether a shadow came in, which the shadow maps then lack.
   */
  update(camera: THREE.PerspectiveCamera, focus: THREE.Vector3, sun: THREE.Vector3, high: number, now: number, everything: boolean) {
    camera.updateMatrixWorld()
    this.span = everything ? 0 : 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.position.distanceTo(focus)
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    if (!matrix.equals(this.sight)) {
      this.sight.copy(matrix)
      this.moved = now
    }
    const room = now - this.moved < RESTS_AFTER ? Math.max(SPARE, this.span * SPARE_MOVING) : SPARE
    const tidy = now - this.tidied > TIDY_EVERY
    if (tidy) this.tidied = now
    const trim = everything ? 0 : trimFor(this.span, high * this.finer, this.trim)
    const trimmed = trim !== this.trim
    this.trim = trim

    let added = false
    for (const entry of this.entries) {
      const { boxes, height, seen, casting } = entry
      // The sun's shadow falls away from it. The other light stands at 45 degrees, so its shadow is as long as the
      // thing is high, and a margin of that size covers it.
      shadow.set(-sun.x, 0, -sun.z).multiplyScalar(height / Math.max(sun.y, 0.2))
      const sees = (box: THREE.Box3, spare: number) => everything || inView(box, spare, NO_SHADOW)
      const casts = (box: THREE.Box3, spare: number) => everything || inView(box, height + spare, shadow)

      const anew = trimmed && entry.trims
      const lacksShadow = boxes.some((box, i) => !casting[i] && casts(box, 0))
      if (!tidy && !anew && !lacksShadow && !boxes.some((box, i) => !seen[i] && sees(box, 0))) continue
      const nextSeen = boxes.map((box) => sees(box, room))
      const nextCasting = boxes.map((box, i) => nextSeen[i] || casts(box, room))
      if (!anew && nextSeen.every((on, i) => on === seen[i]) && nextCasting.every((on, i) => on === casting[i])) continue
      entry.seen = nextSeen
      entry.casting = nextCasting
      entry.show(nextSeen, nextCasting)
      added ||= lacksShadow
    }
    return added
  }
}

/** The things to draw: first those in the picture, then those that only cast a shadow into it. */
export function drawOrder(seen: boolean[], casting: boolean[]) {
  const all = seen.map((_, i) => i)
  const inPicture = all.filter((i) => seen[i])
  return { order: [...inPicture, ...all.filter((i) => casting[i] && !seen[i])], inPicture: inPicture.length }
}

/** Several things in one mesh, so that they take one draw call. Each can still be left out. */
export type Parts = {
  geometry: THREE.BufferGeometry
  /** Where each thing's corners are in the mesh, and the room it takes. */
  ranges: ({ start: number; count: number; box: THREE.Box3 } & Partial<Trimmed>)[]
}

/** Joins geometries without an index into one, and with `trims` readies them to lose their thin parts from afar. Frees the originals. */
export function joinParts(geometries: THREE.BufferGeometry[], trims = false): Parts {
  let start = 0
  const ranges = geometries.map((part) => {
    part.computeBoundingBox()
    const { count } = part.getAttribute('position')
    const range = { start, count, box: (part.boundingBox as THREE.Box3).clone(), ...(trims && sortByWidth(part)) }
    start += count
    return range
  })
  const geometry = mergeGeometries(geometries)
  for (const part of geometries) part.dispose()
  const index = new THREE.BufferAttribute(new Uint32Array(start), 1)
  index.setUsage(THREE.DynamicDrawUsage)
  geometry.setIndex(index)
  return { geometry, ranges }
}

/** Side of the squares that small plants are sorted by, in world units. */
const CELL = 25

/** The square of the map a point is in. */
export function cellOf(x: number, z: number) {
  return `${Math.floor((x + WORLD_W / 2) / CELL)},${Math.floor((z + WORLD_D / 2) / CELL)}`
}

/** 1 up close, 0 once the picture spans more than `gone`, and between the two from `from` on. */
export function growth(span: number, from: number, gone: number) {
  return 1 - THREE.MathUtils.smoothstep(span, from, gone)
}
