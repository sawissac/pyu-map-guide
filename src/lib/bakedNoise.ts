import * as THREE from 'three'

/*
 * The noise behind the clay's grain, dents and stains, worked out once as the page loads instead of for every pixel of
 * every frame. The shader reads it from two small cubes that repeat, see NOISE_GLSL.
 */

/** Texels along each side of a cube. */
const SIDE = 64
/** Texels from one random number to the next in the cube of slopes, which needs its curves drawn out. */
const FINE = 4
/** Steepest slope that fits in a byte. The noise never gets to 2. */
const STEEPEST = 2

const f = Math.fround
const fract = (x: number) => f(x - Math.floor(x))

/** clayHash of glsl.ts, with the precision of the graphics card. */
function hash(px: number, py: number, pz: number) {
  const x = fract(f(px * f(0.1031)))
  const y = fract(f(py * f(0.103)))
  const z = fract(f(pz * f(0.0973)))
  const add = f(f(f(x * f(y + f(33.33))) + f(y * f(x + f(33.33)))) + f(z * f(z + f(33.33))))
  return fract(f(f(f(x + add) + f(y + add)) * f(z + add)))
}

/** The random number at every whole spot of a cube that repeats after `side`, with 0 in the middle of those it covers. */
function lattice(side: number): Float32Array {
  const signed = (i: number) => (i < side / 2 ? i : i - side)
  const numbers = new Float32Array(side ** 3)
  let at = 0
  for (let z = 0; z < side; z++)
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) numbers[at++] = hash(signed(x), signed(y), signed(z))
  return numbers
}

function cube(data: Uint8Array<ArrayBuffer>, format: THREE.PixelFormat): THREE.Data3DTexture {
  const texture = new THREE.Data3DTexture(data, SIDE, SIDE, SIDE)
  texture.format = format
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

/** Only the random numbers. The graphics card blends them, which gives the very noise that clayNoise works out. */
function bakeValues() {
  return cube(Uint8Array.from(lattice(SIDE), (number) => Math.round(number * 255)), THREE.RedFormat)
}

/** Slope along x, y and z. */
function bakeSlopes() {
  const side = SIDE / FINE
  const numbers = lattice(side)
  const at = (x: number, y: number, z: number) => numbers[((z % side) * side + (y % side)) * side + (x % side)]
  const steps = Array.from({ length: FINE }, (_, i) => i / FINE)
  const ease = steps.map((w) => w * w * w * (w * (w * 6 - 15) + 10))
  const steep = steps.map((w) => 30 * w * w * (w * (w - 2) + 1))
  const byte = (slope: number) => Math.round((slope / STEEPEST / 2 + 0.5) * 255)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const data = new Uint8Array(SIDE ** 3 * 4).fill(255)
  // One cell between eight random numbers after the other, and the texels within it.
  for (let cell = 0; cell < numbers.length; cell++) {
    const x = cell % side
    const y = Math.floor(cell / side) % side
    const z = Math.floor(cell / side / side)
    const a = at(x, y, z)
    const b = at(x + 1, y, z)
    const c = at(x, y + 1, z)
    const d = at(x + 1, y + 1, z)
    const e = at(x, y, z + 1)
    const g = at(x + 1, y, z + 1)
    const h = at(x, y + 1, z + 1)
    const l = at(x + 1, y + 1, z + 1)
    for (let k = 0; k < FINE; k++) {
      for (let j = 0; j < FINE; j++) {
        for (let i = 0; i < FINE; i++) {
          const to = (((z * FINE + k) * SIDE + y * FINE + j) * SIDE + x * FINE + i) * 4
          data[to] = byte(steep[i] * mix(mix(b - a, d - c, ease[j]), mix(g - e, l - h, ease[j]), ease[k]))
          data[to + 1] = byte(steep[j] * mix(mix(c - a, d - b, ease[i]), mix(h - e, l - g, ease[i]), ease[k]))
          data[to + 2] = byte(steep[k] * mix(mix(e - a, g - b, ease[i]), mix(h - c, l - d, ease[i]), ease[j]))
        }
      }
    }
  }
  return cube(data, THREE.RGBAFormat)
}

let baked: { uNoiseValues: THREE.IUniform; uNoiseSlopes: THREE.IUniform } | null = null

/** Uniforms for a shader with CLAY_BAKED defined. All of them share the same two cubes. */
export const bakedNoise = () => (baked ??= { uNoiseValues: { value: bakeValues() }, uNoiseSlopes: { value: bakeSlopes() } })
