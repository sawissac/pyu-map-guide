import { useSyncExternalStore } from 'react'
import * as THREE from 'three'
import boyFile from '../chibi/boy.bin?url'
import girlFile from '../chibi/girl.bin?url'
import { CHIBI_LOOKS, type ChibiMove, type ChibiWho } from './chibiLooks'
import { mulberry32 } from './space'

/*
 * The boy and the girl who walk about the 3D map, as blender/chibi_rig.py packs them: the points at three levels of
 * detail, to which a fourth is added here, and every bone in every frame of every move. Loaded once something asks for them. In the units they were
 * modelled in, 15 high and facing +z, unless told otherwise.
 */

type PackedLevel = 'near' | 'middle' | 'far'
const PACKED_LEVELS: PackedLevel[] = ['near', 'middle', 'far']
/** A `speck` is for those who are only a few pixels high, as at a party seen from above. */
export type ChibiLevel = PackedLevel | 'speck'
export const CHIBI_LEVELS: ChibiLevel[] = [...PACKED_LEVELS, 'speck']

/** Points of a speck that are in the same cube with sides of this length are drawn as one, in units of the model. */
const SPECK_CUBE = 1

type Paint = { color: string; light?: string | null; shade?: [number, number, number]; shine?: string; rough?: number; ao?: number; lift?: number }
type Row = { at: number; length: number; count: number; size: number; kind: 'points' | 'triangles' }
type Header = {
  styles: string[]
  faces: string[]
  slots: string[]
  looks: Record<string, Paint>
  blush: Record<string, number>
  unit: number
  bones: number
  /** The bone that the head hangs on. */
  head: number
  frames: number
  matrices: number
  moves: Record<ChibiMove, { row: number; frames: number; seconds: number }>
  speed: { Walk: number; Run: number }
  levels: Record<PackedLevel, Record<'position' | 'normal' | 'paint' | 'art' | 'mark' | 'joints' | 'weights', number> & { groups: { index: number }[] }>
  arrays: Row[]
}

export type ChibiModel = {
  who: ChibiWho
  /** One shape for each hairstyle, at each level. All of a level share their points. */
  shapes: Record<ChibiLevel, THREE.BufferGeometry[]>
  /** Three rows for each bone, a column for each frame. */
  bones: THREE.DataTexture
  /** The bone that the head hangs on. */
  head: number
  /** A row for each set of colours, see `PAINT_COLUMNS`. */
  paint: THREE.DataTexture
  /** Size of one whole step in the positions. */
  unit: number
  blush: THREE.Vector4
  /** Where each move starts in `bones`, and how long it is. */
  moves: Record<ChibiMove, { start: number; frames: number; seconds: number }>
  /** How far the feet push in a second. */
  speed: { Walk: number; Run: number }
}

export type ChibiModels = Record<ChibiWho, ChibiModel>

/** Paints that a model may have, and what is kept for each: colour, light, shine, shade, blush, ink. */
export const PAINT_SLOTS = 32
const PAINT_COLUMNS = 6

/** Colours to pick from. The first of each is the one they were modelled in, and what is named twice is worn more often. */
const WARDROBE = {
  hair: ['', '#3a3340', '#3a3340', '#4a332c', '#6d4530', '#6c4040', '#e8b04a', '#c4693a', '#a093bd', '#e08a92', '#5f8fa8', '#8a5a3c'],
  eyes: ['#e8a67e', '#8fd08a', '#8fc3f0', '#c9aaf0', '#c3c8d2', '#e8a67e'],
  skin: ['', '#ffe9db', '#fbcfae', '#fbcfae', '#e5ab80', '#c98d64', '#93624a'],
  shirt: ['', '#f3eef6', '#bcdcf2', '#f8e3a0', '#f4c3c6', '#c5e3c4', '#d9cbf0', '#f6c9a2', '#7fb6c9', '#e58f7b'],
  legs: ['', '#4a4653', '#a38a60', '#3e5a4c', '#7a3f46', '#4d6f9c', '#6a5a8c', '#c08a4a'],
  shoes: ['', '#643631', '#3a3640', '#e9e2da', '#b04a42', '#3d5a80'],
}

/** His and her tie, and her bow, are always in the blue of the app: `--accent` of the light theme in index.css. The drawings in src/chibi have the same. */
const UNIFORM = { color: '#097aba', light: '#4fa3d8' }
const UNIFORMED = ['Tie', 'Ribbon']

/** What each paint is on the drawing of the eyes, see the shader. */
const DRAWN: Record<string, number> = { Eye_White: 1, Iris: 2, Face_Line: 3 }
/** Whatever else is drawn on the face, and has no light and shade. */
const FLAT = 4

/** The ink line around each paint: its colour, and how wide it is, in units of the model. The same as in Blender. */
const INK: Record<string, [color: string, wide: number]> = {
  Skin_Face: ['#7a3f33', 0.022],
  Skin: ['#7a3f33', 0.022],
  Hair: ['#22100f', 0.016],
  Shirt: ['#5e4e62', 0.018],
  Tie: ['#04202f', 0.018],
  Ribbon: ['#04202f', 0.016],
  Trousers: ['#10142c', 0.02],
  Skirt: ['#10142c', 0.018],
  Sock: ['#5e4e62', 0.016],
  Belt_Leather: ['#120a09', 0.016],
  Shoe_Leather: ['#1c0c0a', 0.02],
  Shoe_Sole: ['#1c0c0a', 0.018],
  Glasses_Frame: ['#2e1614', 0.018],
  Glasses_Temple: ['#1c0c0a', 0.012],
}
/** A little wider than there, as on the page the characters were tried out on. */
const INK_WIDER = 1.25

/** All sets of colours of one of them, in one picture. */
function paintAll({ slots, looks }: Header, who: ChibiWho) {
  const wide = PAINT_SLOTS * PAINT_COLUMNS
  const data = new Float32Array(wide * CHIBI_LOOKS * 4)
  const random = mulberry32(who === 'boy' ? 11 : 29)
  const base = new THREE.Color()
  const other = new THREE.Color()

  for (let row = 0; row < CHIBI_LOOKS; row++) {
    const set = (slot: string, column: number, { r, g, b }: { r: number; g: number; b: number }, last?: number) => {
      const place = slots.indexOf(slot)
      if (place < 0) return
      const at = 4 * (row * wide + column * PAINT_SLOTS + place)
      data.set([r, g, b], at)
      if (last !== undefined) data[at + 3] = last
    }
    for (const slot of slots) {
      const look = UNIFORMED.includes(slot) ? { ...looks[slot], ...UNIFORM } : looks[slot]
      base.set(look.color)
      set(slot, 0, base, look.rough ?? 0.6)
      set(slot, 1, look.light ? other.set(look.light) : other.copy(base).multiplyScalar(1.25), look.lift ?? 0)
      // The sun hits the tops of the shoes harder than the lamps in Blender do.
      set(slot, 2, other.set(slot === 'Shoe_Leather' ? '#a0604f' : (look.shine ?? '#ffffff')), look.ao ?? 0)
      const [r, g, b] = look.shade ?? [1, 1, 1]
      set(slot, 3, { r, g, b }, slot === 'Skin_Face' ? 1 : 0)
      set(slot, 4, other.set('#ff9c8c'), DRAWN[slot] ?? (look.rough === undefined ? FLAT : 0))
      const ink = INK[slot]
      set(slot, 5, other.set(ink?.[0] ?? '#000000'), ink ? ink[1] * INK_WIDER : 0)
    }
    if (row === 0) {
      set('Iris', 1, other.set(WARDROBE.eyes[0]))
      set('Pupil', 0, other.setRGB(0.014, 0.007, 0.007))
      continue
    }

    const pick = (list: string[]) => list[Math.floor(random() * list.length)]
    /** Paints something in another colour, with a light and a shine to go with it. */
    const dye = (slot: string, color: string, light: string, much: number, shine?: string) => {
      if (!color || !looks[slot]) return new THREE.Color(looks[slot]?.color ?? '#ffffff')
      base.set(color)
      set(slot, 0, base)
      set(slot, 1, other.copy(base).lerp(new THREE.Color(light), much))
      if (shine) set(slot, 2, other.copy(base).lerp(new THREE.Color(shine), 0.62))
      return base.clone()
    }
    const tint = (color: THREE.Color, r: number, g: number, b: number) => other.copy(color).multiply(new THREE.Color().setRGB(r, g, b))

    const hair = dye('Hair', pick(WARDROBE.hair), '#ffc9b0', 0.16, '#fff0e6')
    set('Hair', 5, other.copy(hair).multiplyScalar(0.1))
    // Hers lie on the fringe, so they are darker.
    set('Eyebrow', 0, other.copy(hair).multiplyScalar(who === 'girl' ? 0.22 : 0.45))
    const skinColor = pick(WARDROBE.skin)
    for (const slot of ['Skin', 'Skin_Face']) {
      const skin = dye(slot, skinColor, '#ffffff', 0.4)
      set(slot, 4, tint(skin, 1, 0.41, 0.37))
      set(slot, 5, tint(skin, 0.2, 0.06, 0.05))
      set('Blush_Line', 0, tint(skin, 0.91, 0.47, 0.42))
      set('Eyelid_Crease', 0, tint(skin, 0.7, 0.44, 0.38))
    }
    const eyes = new THREE.Color(pick(WARDROBE.eyes))
    set('Iris', 1, eyes)
    set('Pupil', 0, tint(eyes, 0.017, 0.016, 0.03))
    dye('Shirt', pick(WARDROBE.shirt), '#ffffff', 0.6)
    // The ties were picked here. Without this, all that comes after would change for everyone.
    random()
    const lower = who === 'girl' ? 'Skirt' : 'Trousers'
    set(lower, 5, dye(lower, pick(WARDROBE.legs), '#c8d0ff', 0.12).multiplyScalar(0.14))
    const shoes = dye('Shoe_Leather', pick(WARDROBE.shoes), '#ffffff', 0.2)
    set('Shoe_Leather', 2, other.copy(shoes).lerp(new THREE.Color('#ffd9cc'), 0.2))
    set('Shoe_Leather', 5, shoes.multiplyScalar(0.14))
  }
  const texture = new THREE.DataTexture(data, wide, CHIBI_LOOKS, THREE.RGBAFormat, THREE.FloatType)
  texture.needsUpdate = true
  return texture
}

/** Which way the ink line goes from each point. Points in the same place share it, so that the line has no gaps at sharp edges. */
function outward(position: THREE.BufferAttribute, normal: THREE.BufferAttribute, mark: THREE.BufferAttribute) {
  const sums = new Map<number, THREE.Vector3>()
  const places = Array.from({ length: position.count }, (_, i) => {
    const place = (((position.getX(i) + 32768) * 65536 + position.getY(i) + 32768) * 65536 + position.getZ(i) + 32768) * PAINT_SLOTS + mark.getX(i)
    const sum = sums.get(place) ?? new THREE.Vector3()
    sums.set(place, sum.set(sum.x + normal.getX(i), sum.y + normal.getY(i), sum.z + normal.getZ(i)))
    return sum
  })
  for (const sum of sums.values()) sum.normalize()
  const out = new Int8Array(position.count * 4)
  for (const [i, { x, y, z }] of places.entries()) out.set([x * 127, y * 127, z * 127], i * 4)
  return new THREE.BufferAttribute(out, 4, true)
}

/** The same shape with about a fifth of the triangles. It shares its points with the first, and only joins them up anew. */
function roughOut(shape: THREE.BufferGeometry, cube: number) {
  const { position, aMark: mark } = shape.attributes
  const chosen = new Map<string, number>()
  const stands = (point: number) => {
    const [x, y, z] = [position.getX(point), position.getY(point), position.getZ(point)].map((at) => Math.round(at / cube))
    // Two paints never become one, so that each keeps its colour.
    const key = `${x},${y},${z},${mark.getX(point)}`
    const first = chosen.get(key)
    if (first !== undefined) return first
    chosen.set(key, point)
    return point
  }
  const index = shape.index as THREE.BufferAttribute
  const kept: number[] = []
  const seen = new Set<string>()
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => stands(index.getX(i + k)))
    if (a === b || b === c || c === a) continue
    const key = [a, b, c].sort((one, other) => one - other).join()
    if (seen.has(key)) continue
    seen.add(key)
    kept.push(a, b, c)
  }
  const rough = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(shape.attributes)) rough.setAttribute(name, attribute)
  rough.setIndex(new THREE.BufferAttribute(new Uint16Array(kept), 1))
  return rough
}

async function load(who: ChibiWho, url: string): Promise<ChibiModel> {
  const [answer, { MeshoptDecoder }] = await Promise.all([fetch(url), import('three/addons/libs/meshopt_decoder.module.js')])
  if (!answer.ok) throw new Error(`The ${who} did not load: ${answer.status}`)
  const [file] = await Promise.all([answer.arrayBuffer(), MeshoptDecoder.ready])
  const long = new DataView(file).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as Header
  const { bones, frames, levels, arrays, faces, blush } = header

  const unpack = (index: number) => {
    const { at, length, count, size, kind } = arrays[index]
    const out = new Uint8Array(count * size)
    const from = new Uint8Array(file, 4 + long + at, length)
    if (kind === 'triangles') MeshoptDecoder.decodeIndexBuffer(out, count, size, from)
    else MeshoptDecoder.decodeVertexBuffer(out, count, size, from)
    return out
  }

  const packed = Object.fromEntries(
    PACKED_LEVELS.map((level) => {
      const { position, normal, paint, art, mark, joints, weights, groups } = levels[level]
      const whole = (index: number, size: number) => new THREE.BufferAttribute(new Int16Array(unpack(index).buffer), size)
      const share = (index: number, size: number) => new THREE.BufferAttribute(new Int8Array(unpack(index).buffer), size, true)
      const artwork = whole(art, 2)
      artwork.normalized = true
      const points = {
        position: whole(position, 4),
        normal: share(normal, 4),
        aPaint: share(paint, 4),
        aArt: artwork,
        aMark: new THREE.BufferAttribute(unpack(mark), 4),
        aJoints: new THREE.BufferAttribute(unpack(joints), 4),
        aWeights: new THREE.BufferAttribute(unpack(weights), 4, true),
      }
      // Only those who are large in the picture have an ink line. On the others it would be thinner than a pixel.
      const all = level === 'near' ? { ...points, aHull: outward(points.position, points.normal, points.aMark) } : points
      // First what all have, then each hairstyle.
      const [common, ...styles] = groups.map(({ index }) => new Uint32Array(unpack(index).buffer))
      const made = styles.map((style) => {
        const geometry = new THREE.BufferGeometry()
        for (const [name, attribute] of Object.entries(all)) geometry.setAttribute(name, attribute)
        geometry.setIndex(new THREE.BufferAttribute(new Uint16Array([...common, ...style]), 1))
        return geometry
      })
      return [level, made]
    }),
  ) as Record<PackedLevel, THREE.BufferGeometry[]>
  const shapes = { ...packed, speck: packed.far.map((shape) => roughOut(shape, SPECK_CUBE / header.unit)) }

  // Each move gets its first frame once more at its end, so that the graphics card can blend from any frame to the next.
  const flat = new Uint16Array(unpack(header.matrices).buffer)
  const names = Object.keys(header.moves) as ChibiMove[]
  const wide = frames + names.length
  const rows = bones * 3
  const spread = new Uint16Array(wide * rows * 4)
  const moves = {} as ChibiModel['moves']
  let start = 0
  for (const name of names) {
    const move = header.moves[name]
    for (let row = 0; row < rows; row++) {
      const from = (row * frames + move.row) * 4
      const to = (row * wide + start) * 4
      spread.set(flat.subarray(from, from + move.frames * 4), to)
      spread.set(flat.subarray(from, from + 4), to + move.frames * 4)
    }
    moves[name] = { start, frames: move.frames, seconds: move.seconds }
    start += move.frames + 1
  }
  const matrices = new THREE.DataTexture(spread, wide, rows, THREE.RGBAFormat, THREE.HalfFloatType)
  matrices.minFilter = matrices.magFilter = THREE.LinearFilter
  matrices.needsUpdate = true

  return {
    who,
    shapes,
    bones: matrices,
    head: header.head,
    paint: paintAll(header, who),
    unit: header.unit,
    blush: new THREE.Vector4(...faces.map((face) => blush[face] ?? 1)),
    moves,
    speed: header.speed,
  }
}

let models: ChibiModels | null = null
let asked = false
const listeners = new Set<() => void>()
/** Told when they could not be fetched. */
const losses = new Set<() => void>()

/** Fetches them, unless that was done. Without them the map goes on as it is, and the next one to ask tries again. */
function ask() {
  if (asked) return
  asked = true
  Promise.all([load('boy', boyFile), load('girl', girlFile)]).then(
    ([boy, girl]) => {
      models = { boy, girl }
      for (const listener of listeners) listener()
    },
    (error: unknown) => {
      asked = false
      console.warn('The boys and girls are not on the map.', error)
      for (const loss of losses) loss()
    },
  )
}

const never = () => () => {}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  ask()
  return () => {
    listeners.delete(listener)
  }
}

/** The models, or null until they are there. Nothing is fetched as long as they are not `wanted`. */
export const useChibiModels = (wanted: boolean) => useSyncExternalStore(wanted ? subscribe : never, () => models)

/** Fetches them, and calls back if that does not work. Returns a function that stops waiting for it. */
export function watchChibis(onMissing: () => void) {
  losses.add(onMissing)
  ask()
  return () => {
    losses.delete(onMissing)
  }
}
