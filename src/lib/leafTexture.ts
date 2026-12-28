import * as THREE from 'three'
import { clayUniforms } from './clayMaterial'
import { mulberry32 } from './space'

/*
 * Leaves pressed into the clay. A tile of overlapping leaves is drawn once, in code, and laid over foliage from three
 * sides. It holds slopes and shade, no colour, so every tree keeps its own. From afar it blurs into the plain clay.
 */

/** What is pressed into a surface: the value of its `leaf` attribute. */
export const PLAIN = 0
export const LEAVES = 1
export const NEEDLES = 2
export const PETALS = 3
export const SMALL_LEAVES = 4
export type Leaf = typeof PLAIN | typeof LEAVES | typeof NEEDLES | typeof PETALS | typeof SMALL_LEAVES

/**
 * Height of the picture, in world units, up to which leaves are worth drawing. It is the zoom shown on the map. Beyond
 * it trees are plain clay, which is faster.
 */
const LEAVES_UP_TO = 40

/** Whether leaves show at a zoom. `now` is whether they do already, so that they do not flicker at the limit. */
export const leavesShow = (span: number, now: boolean) => span < LEAVES_UP_TO + (now ? 0.5 : 0)

type Tile = {
  /** Length and width of one leaf, as a share of the tile. */
  long: number
  wide: number
  count: number
  /** How far leaves turn away from hanging straight down, in radians. */
  stray: number
  /** 0 is widest in the middle, 1 near the stalk. */
  heart: number
  seed: number
}

/** Side of a tile, in pixels. A tile covers 1.25 world units. */
const SIZE = 256

/** Red and green: slope across and up. Blue: shade, where the tile's average is half. */
function bake({ long, wide, count, stray, heart, seed }: Tile): THREE.DataTexture {
  const random = mulberry32(seed)
  const slopeX = new Float32Array(SIZE * SIZE)
  const slopeY = new Float32Array(SIZE * SIZE)
  const shade = new Float32Array(SIZE * SIZE).fill(0.45)
  const half = (long * SIZE) / 2
  /** Half the width of a leaf at a point along it, as a share of its widest. */
  const edge = (t: number) => (Math.abs(t) >= 1 ? 0 : Math.pow(1 - t * t, 0.72) * (1 - heart * 0.45 * t))
  for (let n = 0; n < count; n++) {
    const [cx, cy] = [random() * SIZE, random() * SIZE]
    const turn = -Math.PI / 2 + (random() - 0.5) * 2 * stray
    const [ux, uy] = [Math.cos(turn), Math.sin(turn)]
    const l = half * (0.8 + random() * 0.4)
    const w = ((wide * SIZE) / 2) * (0.85 + random() * 0.3)
    const tone = 0.86 + random() * 0.32
    const lean = (random() - 0.5) * 0.5
    const reach = Math.ceil(l * 1.3)
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        // Along the leaf from stalk to tip, and across it.
        const u = (dx * ux + dy * uy) / l
        const v = (dy * ux - dx * uy) / w
        if (Math.abs(u) > 1.14 || Math.abs(v) > 1.6) continue
        const at = ((Math.round(cy) + dy + SIZE * 2) % SIZE) * SIZE + ((Math.round(cx) + dx + SIZE * 2) % SIZE)
        const rim = edge(u)
        if (Math.abs(v) > rim || rim === 0) {
          // Shade it casts on the leaves below.
          const wider = edge(u / 1.14) * 1.24
          if (Math.abs(v) < wider) shade[at] *= 0.8
          continue
        }
        const across = v / rim
        // Two halves folded along a rib, with a worn edge.
        const fold = Math.sign(across) * (0.3 + 0.75 * Math.abs(across) ** 3)
        const rib = Math.exp(-((v * w) ** 2) / 1.5)
        const down = 0.34 * Math.max(0, u) ** 2 + 0.16
        slopeX[at] = -uy * (-fold + lean) + ux * -down
        slopeY[at] = ux * (-fold + lean) + uy * -down
        shade[at] = tone * (0.74 + 0.3 * (u * 0.5 + 0.5)) * (1 - 0.2 * rib) * (1 - 0.14 * Math.abs(across) ** 4)
      }
    }
  }
  const mean = shade.reduce((sum, s) => sum + s, 0) / shade.length
  const data = new Uint8Array(SIZE * SIZE * 4)
  const byte = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255)
  for (let i = 0; i < shade.length; i++) {
    data[i * 4] = byte(slopeX[i] * 0.4 + 0.5)
    data[i * 4 + 1] = byte(slopeY[i] * 0.4 + 0.5)
    data[i * 4 + 2] = byte((shade[i] / mean) * 0.5)
    data[i * 4 + 3] = 255
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

const READ_LEAF = /* glsl */ `
#define LEAF_TILES 0.8
varying float vLeaf;
uniform sampler2D uLeaves;
uniform sampler2D uNeedles;
uniform sampler2D uPetals;
uniform float uLeafDepth;
vec3 readLeaf(vec2 p) {
  if (vLeaf > 3.5) return texture(uLeaves, p * 1.7).rgb;
  if (vLeaf > 2.5) return texture(uPetals, p).rgb;
  if (vLeaf > 1.5) return texture(uNeedles, p).rgb;
  return texture(uLeaves, p).rgb;
}
`

const PRESS_LEAVES = /* glsl */ `
if (vLeaf > 0.5) {
  vec3 side = inverseTransformDirection(normalize(vNormal), viewMatrix);
  vec3 weight = pow(abs(side), vec3(12.0));
  weight /= weight.x + weight.y + weight.z;
  vec3 p = vClayPos * LEAF_TILES;
  vec3 ax = readLeaf(p.zy);
  vec3 ay = readLeaf(p.xz + 0.37);
  vec3 az = readLeaf(p.xy + 0.71);
  vec3 slope = vec3(0.0);
  slope.zy += (ax.xy - 0.5) * weight.x;
  slope.xz += (ay.xy - 0.5) * weight.y;
  slope.xy += (az.xy - 0.5) * weight.z;
  clayRelief -= slope * 2.5 * uLeafDepth;
  float shade = dot(vec3(ax.z, ay.z, az.z), weight) * 2.0;
  diffuseColor.rgb *= mix(1.0, shade, 0.85);
  clayOcclusion *= mix(1.0, min(shade, 1.0), 0.5);
}
`

let tiles: ReturnType<typeof bakeTiles> | null = null

/** The tiles take a moment to draw, so all materials share them. */
function bakeTiles() {
  return {
    uLeaves: { value: bake({ long: 0.2, wide: 0.115, count: 430, stray: 1.15, heart: 0.5, seed: 4 }) },
    uNeedles: { value: bake({ long: 0.2, wide: 0.034, count: 1700, stray: 0.5, heart: 0, seed: 9 }) },
    uPetals: { value: bake({ long: 0.1, wide: 0.088, count: 1500, stray: Math.PI, heart: -0.5, seed: 14 }) },
  }
}

/**
 * Wind in the leaves, more the higher up they are, and each plant in its own time. Only where it is drawn moves: the
 * clay and its leaves are still worked out from where it stands, so they travel with it.
 */
const SWAY = /* glsl */ `
vec3 standing = transformed;
if (leaf > 0.5) {
  float gust = uStepTime * 1.7;
  #ifdef USE_INSTANCING
  gust += instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
  #endif
  float high = smoothstep(0.1, 2.5, standing.y);
  transformed.x += (sin(gust) + 0.4 * sin(gust * 2.7 + standing.y * 3.0)) * 0.1 * high;
  transformed.z += cos(gust * 0.8 + standing.y) * 0.065 * high;
  transformed.y += sin(uStepTime * 6.0 + dot(standing, vec3(7.0, 11.0, 5.0))) * 0.014 * high;
}
#include <project_vertex>
transformed = standing;
`

/** Teaches a clay material to draw leaves, needles or petals on every part whose `leaf` attribute asks for them. */
export function withLeaves(material: THREE.MeshStandardMaterial, depth = 0.72): THREE.MeshStandardMaterial {
  tiles ??= bakeTiles()
  const uniforms = {
    ...tiles,
    uLeafDepth: { value: depth },
  }
  const before = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms, { uStepTime: clayUniforms.uStepTime })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float leaf;\nvarying float vLeaf;\nuniform float uStepTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = leaf;')
      .replace('#include <project_vertex>', SWAY)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${READ_LEAF}`)
      .replace('#include <roughnessmap_fragment>', `${PRESS_LEAVES}\n#include <roughnessmap_fragment>`)
  }
  material.customProgramCacheKey = () => `${key}-leaves`
  return material
}
