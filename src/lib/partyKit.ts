import * as THREE from 'three'
import { clayUniforms, createClayMaterial } from './clayMaterial'
import { bar, block, merged, tinted } from './parts'

/*
 * Everything a party is put together from. Each piece is one small shape that stands on y = 0, or hangs from it, and faces
 * +z. It is made once, and all its copies at all parties are drawn in a single call, so a party costs a few matrices and
 * no geometry of its own. A copy's colour is multiplied with the colours of the piece, so what should take on the colour
 * of the party is white here. In world units.
 */

export type PieceId =
  | 'cord'
  | 'flag'
  | 'bulb'
  | 'globe'
  | 'pole'
  | 'ball'
  | 'balloon'
  | 'lantern'
  | 'gift'
  | 'cake'
  | 'stall'
  | 'awning'
  | 'table'
  | 'stage'
  | 'screen'
  | 'speaker'
  | 'tree'
  | 'star'
  | 'cane'
  | 'cap'
  | 'drum'
  | 'carpet'
  | 'barrier'

type Motion = 'sway' | 'drift'

export type Piece = {
  make: () => THREE.BufferGeometry
  /** Shines by itself, brighter at night. */
  glows?: boolean
  motion?: Motion
  /** Too small to see from far away, where it is left out. */
  fine?: boolean
  /** How much room it takes from the character: a radius, or several circles in its own space, each by its middle and radius. */
  solid?: number | [x: number, z: number, radius: number][]
}

const CREAM = '#f4ead8'
const TIMBER = '#a9794f'
const DARK = '#3c4247'
const STEEL = '#8f989c'
const RED = '#d0472f'
const WHITE = '#f4efe4'
const GOLD = '#e3b341'
const FIR = ['#2f6b47', '#38794f', '#418658', '#4a9361']

const ball = (radius: number, detail: number) => new THREE.IcosahedronGeometry(radius, detail)
/** Smooth all round, unlike the flat faces that the stock ball comes with. */
function round(radius: number, detail: number, color: THREE.ColorRepresentation, at: [number, number, number] = [0, 0, 0], tall = 1) {
  const geometry = ball(radius, detail)
  geometry.setAttribute('normal', geometry.getAttribute('position').clone())
  geometry.normalizeNormals()
  return tinted(geometry.scale(1, tall, 1).translate(...at), color)
}
const drum = (top: number, bottom: number, height: number, y: number, color: THREE.ColorRepresentation, sides = 18) =>
  tinted(new THREE.CylinderGeometry(top, bottom, height, sides).translate(0, y + height / 2, 0), color)

function flag() {
  const shape = new THREE.Shape([new THREE.Vector2(-0.1, 0), new THREE.Vector2(0, -0.24), new THREE.Vector2(0.1, 0)])
  return tinted(new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false }).translate(0, 0, -0.007), '#ffffff')
}

/** On a string, tied down at its foot. */
const balloon = () => merged([bar([0, 0, 0], [0, 0.86, 0], 0.008, '#cfcac0', 3), round(0.19, 2, '#ffffff', [0, 1.05, 0], 1.18), tinted(new THREE.ConeGeometry(0.045, 0.07, 6).translate(0, 0.82, 0), '#dddddd')])

/** A paper lantern of Yi Peng, open below, where its flame lights it up. */
function lantern() {
  const paper = new THREE.CylinderGeometry(0.2, 0.15, 0.46, 12, 4).toNonIndexed()
  const at = paper.getAttribute('position')
  const colors = new Float32Array(at.count * 3)
  for (let i = 0; i < at.count; i++) colors.fill(THREE.MathUtils.lerp(1.25, 0.72, (at.getY(i) + 0.23) / 0.46), i * 3, i * 3 + 3)
  paper.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  paper.deleteAttribute('uv')
  return merged([paper, drum(0.155, 0.155, 0.03, -0.25, '#8a5a34', 12)])
}

const gift = () => merged([block([0, 0, 0], [0.32, 0.26, 0.32], '#d6d6d6'), block([0, 0.24, 0], [0.35, 0.06, 0.35], '#e8e8e8'), block([0, 0, 0], [0.07, 0.31, 0.36], '#ffffff'), block([0, 0, 0], [0.36, 0.31, 0.07], '#ffffff'), round(0.05, 1, '#ffffff', [0.05, 0.33, 0]), round(0.05, 1, '#ffffff', [-0.05, 0.33, 0])])

function cake() {
  const parts: THREE.BufferGeometry[] = [drum(0.86, 0.86, 0.06, 0, STEEL, 24)]
  const tiers: [number, number, string][] = [[0.74, 0.06, '#f3a9bd'], [0.54, 0.44, CREAM], [0.34, 0.8, '#f3a9bd']]
  for (const [radius, y, color] of tiers) {
    parts.push(drum(radius, radius, 0.36, y, color, 24))
    // Icing round the top edge.
    const count = Math.round(radius * 18)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      parts.push(round(0.065, 1, WHITE, [Math.cos(a) * radius, y + 0.36, Math.sin(a) * radius]))
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    parts.push(bar([Math.cos(a) * 0.2, 1.14, Math.sin(a) * 0.2], [Math.cos(a) * 0.2, 1.38, Math.sin(a) * 0.2], 0.022, i % 2 ? '#3fa7a3' : GOLD, 5))
  }
  return merged(parts)
}

/** How high the step behind the counter of a stall is, for who sells there to look over it. */
export const STALL_STEP = 0.16

function stall() {
  const parts = [block([0, 0, -0.26], [0.62, STALL_STEP, 0.32], '#8d6440'), block([0, 0, 0.1], [1.06, 0.4, 0.4], TIMBER), block([0, 0.4, 0.1], [1.16, 0.05, 0.5], '#c99a5b')]
  for (const x of [-0.53, 0.53]) for (const [z, y] of [[-0.3, 1.2], [0.33, 1]]) parts.push(bar([x, 0, z], [x, y, z], 0.026, CREAM, 5))
  // Trays of food.
  const food = ['#d9632b', '#e6b13a', '#7fa650', '#c0563b']
  food.forEach((color, i) => {
    const x = (i - 1.5) * 0.25
    parts.push(block([x, 0.45, 0.1], [0.21, 0.03, 0.3], CREAM))
    for (const z of [0.02, 0.18]) parts.push(round(0.064, 0, color, [x - 0.04, 0.51, z]), round(0.057, 0, color, [x + 0.05, 0.5, z + 0.03]))
  })
  return merged(parts)
}

/** The striped roof of a stall. */
function awning() {
  const stripes = 7
  const wide = 1.24 / stripes
  return merged(
    Array.from({ length: stripes }, (_, i) => {
      const x = (i - (stripes - 1) / 2) * wide
      const color = i % 2 ? '#7d7d7d' : '#ffffff'
      const slope = new THREE.BoxGeometry(wide, 0.03, 0.92).rotateX(0.31).translate(x, 1.12, 0.06)
      return [tinted(slope, color), block([x, 0.87, 0.495], [wide, 0.12, 0.02], color)]
    }).flat(),
  )
}

function table() {
  const parts = [drum(0.27, 0.31, 0.36, 0, '#ffffff'), drum(0.05, 0.05, 0.03, 0.36, '#f5f5f5', 10)]
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    const at: [number, number, number] = [Math.cos(a) * 0.47, 0, Math.sin(a) * 0.47]
    parts.push(tinted(new THREE.CylinderGeometry(0.085, 0.07, 0.2, 10).translate(at[0], 0.1, at[2]), '#8c8c8c'))
    parts.push(tinted(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 10).translate(at[0] * 0.36, 0.367, at[2] * 0.36), '#ffffff'))
  }
  return merged(parts)
}

function stage() {
  const parts = [block([0, 0, 0], [3, 0.34, 1.7], DARK), block([0, 0.34, 0], [3.06, 0.04, 1.76], TIMBER)]
  for (const x of [-1.42, 1.42]) {
    for (const z of [-0.76, 0.76]) parts.push(block([x, 0.38, z], [0.1, 1.95, 0.1], STEEL))
    parts.push(block([x, 2.28, 0], [0.1, 0.1, 1.62], STEEL), block([x * 0.62, 0, 0.98], [0.5, 0.17, 0.24], TIMBER))
  }
  for (const z of [-0.76, 0.76]) parts.push(block([0, 2.28, z], [2.94, 0.1, 0.1], STEEL))
  // Lamps under the front beam.
  for (let i = 0; i < 5; i++) parts.push(tinted(new THREE.CylinderGeometry(0.05, 0.09, 0.18, 8).rotateX(0.5).translate((i - 2) * 0.56, 2.17, 0.72), DARK))
  // A drum kit, and a microphone.
  parts.push(tinted(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 14).rotateX(Math.PI / 2).translate(0, 0.56, -0.42), RED))
  for (const x of [-0.24, 0.24]) parts.push(tinted(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 12).translate(x, 0.66, -0.36), RED), tinted(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 12).rotateZ(x * 0.8).translate(x * 1.7, 0.88, -0.44), GOLD))
  parts.push(bar([0, 0.38, 0.5], [0, 0.78, 0.5], 0.014, STEEL, 5), round(0.036, 1, DARK, [0, 0.8, 0.5]))
  return merged(parts)
}

/** The wall of light behind the band. */
function screen() {
  const heights = [0.35, 0.62, 0.9, 0.55, 1, 0.74, 0.42, 0.86, 0.58, 0.3]
  return merged([
    block([0, 0.5, -0.72], [2.7, 1.62, 0.04], '#4a4a4a'),
    ...heights.map((high, i) => block([(i - 4.5) * 0.255, 0.6, -0.69], [0.18, high * 1.35, 0.03], i % 2 ? '#ffffff' : '#c4c4c4')),
  ])
}

const speaker = () => {
  const cone = (y: number, radius: number) => tinted(new THREE.CylinderGeometry(radius, radius * 0.7, 0.03, 14).rotateX(Math.PI / 2).translate(0, y, 0.165), STEEL)
  return merged([block([0, 0, 0], [0.42, 0.92, 0.32], DARK), cone(0.27, 0.15), cone(0.64, 0.12)])
}

function tree() {
  const parts = [drum(0.09, 0.12, 0.34, 0, '#77573f', 8)]
  FIR.forEach((color, i) => parts.push(tinted(new THREE.ConeGeometry(0.88 - i * 0.18, 0.92, 14).translate(0, 0.72 + i * 0.5, 0), color)))
  const baubles = [RED, GOLD, WHITE, '#3f78c4']
  for (let i = 0; i < 34; i++) {
    const up = i / 34
    const a = i * 2.4
    const radius = 0.86 * (1 - up) + 0.1
    parts.push(round(0.066, 0, baubles[i % baubles.length], [Math.cos(a) * radius, 0.36 + up * 1.95, Math.sin(a) * radius]))
  }
  return merged(parts)
}

function star() {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const radius = i % 2 ? 0.1 : 0.24
    return new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius)
  })
  return tinted(new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035), '#ffffff')
}

/** Striped, with a hook at the top. */
function cane() {
  const path: [number, number][] = [...Array.from({ length: 7 }, (_, i): [number, number] => [0, i * 0.13]), ...Array.from({ length: 6 }, (_, i): [number, number] => [0.15 - Math.cos(((i + 1) / 6) * Math.PI) * 0.15, 0.78 + Math.sin(((i + 1) / 6) * Math.PI) * 0.15])]
  return merged(path.slice(1).map(([x, y], i) => bar([path[i][0], path[i][1], 0], [x, y, 0], 0.05, i % 2 ? RED : WHITE, 8)))
}

/** A graduate's cap, large enough to stand by itself. */
function cap() {
  const navy = '#22406e'
  return merged([
    drum(0.44, 0.48, 0.3, 0, navy, 20),
    tinted(new THREE.BoxGeometry(1.24, 0.07, 1.24).rotateY(Math.PI / 4).translate(0, 0.33, 0), '#2b4d82'),
    round(0.06, 1, GOLD, [0, 0.4, 0]),
    bar([0, 0.39, 0], [0.42, 0.385, 0.42], 0.022, GOLD, 5),
    bar([0.42, 0.385, 0.42], [0.45, 0.02, 0.45], 0.022, GOLD, 5),
    tinted(new THREE.ConeGeometry(0.075, 0.22, 8).translate(0.45, 0, 0.45), GOLD),
  ])
}

function barrier() {
  const parts = [-0.4, 0.4].map((x) => block([x, 0, 0], [0.06, 0.5, 0.3], DARK))
  for (let i = 0; i < 6; i++) for (const y of [0.2, 0.4]) parts.push(block([(i - 2.5) * 0.18, y, 0], [0.18, 0.13, 0.07], i % 2 ? WHITE : RED))
  return merged(parts)
}

export const PIECES: Record<PieceId, Piece> = {
  // One unit long, to be stretched.
  cord: { make: () => block([0, -0.008, 0], [1, 0.016, 0.016], '#4d4339'), fine: true },
  flag: { make: flag, motion: 'sway', fine: true },
  // By the hundred, so as few corners as still look round.
  bulb: { make: () => round(0.052, 0, '#ffffff', [0, -0.05, 0], 1.2), glows: true, fine: true },
  globe: { make: () => round(0.05, 1, '#ffffff', [0, -0.05, 0], 1.2), glows: true },
  pole: { make: () => drum(0.032, 0.042, 1, 0, '#ffffff', 7), solid: 0.1 },
  ball: { make: () => round(1, 2, '#ffffff') },
  balloon: { make: balloon, motion: 'sway' },
  lantern: { make: lantern, glows: true, motion: 'drift' },
  gift: { make: gift, solid: 0.2 },
  cake: { make: cake, solid: 0.8 },
  stall: { make: stall, solid: 0.5 },
  awning: { make: awning },
  table: { make: table, solid: 0.4 },
  stage: { make: stage, solid: [[-0.75, 0, 0.88], [0, 0, 0.88], [0.75, 0, 0.88]] },
  screen: { make: screen, glows: true },
  speaker: { make: speaker, solid: 0.28 },
  tree: { make: tree, solid: 0.7 },
  star: { make: star, glows: true },
  cane: { make: cane, solid: 0.1 },
  cap: { make: cap, solid: 0.6 },
  drum: { make: () => drum(1, 1, 1, 0, '#ffffff', 24) },
  carpet: { make: () => block([0, 0, 0], [1, 1, 1], '#ffffff') },
  barrier: { make: barrier, solid: [[-0.4, 0, 0.12], [0, 0, 0.12], [0.4, 0, 0.12]] },
}

/** The shape of each piece, once it was asked for. They are few and small, so they are kept. */
const shapes = new Map<PieceId, THREE.BufferGeometry>()
export function pieceShape(id: PieceId): THREE.BufferGeometry {
  const known = shapes.get(id)
  if (known) return known
  const made = PIECES[id].make()
  shapes.set(id, made)
  return made
}

/** How each copy moves by itself, on the graphics card. Copies are out of step, as each goes by where it stands. */
const MOTION: Record<Motion, string> = {
  // What is tied at one end moves most at the other.
  sway: 'transformed.xz += vec2(sin(uStepTime * 1.3 + partyBeat), cos(uStepTime * 1.1 + partyBeat)) * 0.08 * abs(position.y);',
  drift: 'transformed += vec3(sin(uStepTime * 0.37 + partyBeat) * 0.35, sin(uStepTime * 0.52 + partyBeat * 1.7) * 0.45, cos(uStepTime * 0.31 + partyBeat) * 0.35);',
}

function moving(material: THREE.Material, motion?: Motion) {
  if (!motion) return material
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    shader.uniforms.uStepTime = clayUniforms.uStepTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uStepTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float partyBeat = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3; ${MOTION[motion]} }\n#endif`)
  }
  material.customProgramCacheKey = () => `${key}-party-${motion}`
  return material
}

export type PartyMaterials = { of: (piece: Piece) => THREE.Material; shine: (night: number) => void; dispose: () => void }

/** One material for each way of looking and moving, for all pieces together. */
export function createPartyMaterials(): PartyMaterials {
  const made = new Map<string, THREE.Material>()
  let shine = 1
  return {
    of: ({ glows, motion }) => {
      const key = `${glows} ${motion}`
      const known = made.get(key)
      if (known) return known
      const plain = glows ? new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(shine) }) : createClayMaterial({ vertexColors: true, roughness: 0.6, dent: 0.25 })
      const material = moving(plain, motion)
      made.set(key, material)
      return material
    },
    shine: (night) => {
      shine = 1 + night * 1.6
      for (const material of made.values()) if (material instanceof THREE.MeshBasicMaterial) material.color.setScalar(shine)
    },
    dispose: () => {
      for (const material of made.values()) material.dispose()
    },
  }
}
