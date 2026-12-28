import * as THREE from 'three'
import { merged, tinted } from './parts'

/* The tall flagpole by the avenue, and the Thai flag on it. In world units, standing on y = 0. */

export const POLE_HEIGHT = 9.4
/** Size of the flag. Three by two, as the law has it. */
const LONG = 3
const HIGH = 2
const FLAG_TOP = POLE_HEIGHT - 0.28

const STEEL = '#c3cbd0'
const STEEL_DARK = '#98a3aa'
const GOLD = '#d9a94a'
const STONE = '#d8d0c0'

/** A round piece standing on `y`, narrower at the top. */
const round = (x: number, y: number, z: number, high: number, foot: number, top: number, color: string, sides = 12) =>
  tinted(new THREE.CylinderGeometry(top, foot, high, sides).translate(x, y + high / 2, z), color)

/** A pole in three lengths, each thinner than the last, held up by a ring of short pipes with gold collars. */
export function createPole(): THREE.BufferGeometry {
  const pipes = [0, 1, 2, 3].flatMap((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const [x, z] = [Math.cos(a) * 0.2, Math.sin(a) * 0.2]
    return [round(x, 0.1, z, 1.05, 0.1, 0.09, STEEL_DARK, 8), round(x, 1.1, z, 0.1, 0.125, 0.125, GOLD, 8)]
  })
  return merged([
    round(0, -0.04, 0, 0.14, 0.5, 0.47, STONE, 20),
    ...pipes,
    round(0, 0.1, 0, 3.5, 0.15, 0.115, STEEL),
    round(0, 3.6, 0, 3, 0.095, 0.08, STEEL),
    round(0, 6.6, 0, POLE_HEIGHT - 6.6, 0.062, 0.05, STEEL),
    ...[3.55, 6.55].map((y) => round(0, y, 0, 0.09, 0.13, 0.13, STEEL_DARK)),
    // The disc on top, and a lightning rod.
    round(0, POLE_HEIGHT, 0, 0.09, 0.15, 0.15, GOLD),
    round(0, POLE_HEIGHT + 0.09, 0, 0.62, 0.022, 0.012, STEEL_DARK, 5),
  ])
}

const RED = new THREE.Color('#dc2436')
const WHITE = new THREE.Color('#fffdf6')
const BLUE = new THREE.Color('#2b3f9e')
/** Stripes from the top down, in sixths of the height. */
const STRIPES = [
  { color: RED, from: 0, to: 1 },
  { color: WHITE, from: 1, to: 2 },
  { color: BLUE, from: 2, to: 4 },
  { color: WHITE, from: 4, to: 5 },
  { color: RED, from: 5, to: 6 },
]
const COLUMNS = 22

export type Flag = {
  geometry: THREE.BufferGeometry
  /** Moves the cloth to where it is at a moment, in seconds. */
  wave: (time: number) => void
}

/** The flag, flying along +x from the pole. */
export function createFlag(): Flag {
  /** Place of each corner on the flat cloth: along it from the pole, and down it, both from 0 to 1. */
  const places: [number, number][] = []
  const colors: number[] = []
  const index: number[] = []
  // Stripes do not share corners, so that their edges stay sharp.
  for (const { color, from, to } of STRIPES) {
    const first = places.length
    const rows = to - from
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= COLUMNS; column++) {
        places.push([column / COLUMNS, (from + row) / 6])
        colors.push(color.r, color.g, color.b)
        if (row === rows || column === COLUMNS) continue
        const a = first + row * (COLUMNS + 1) + column
        const b = a + COLUMNS + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const position = new THREE.BufferAttribute(new Float32Array(places.length * 3), 3)
  const normal = new THREE.BufferAttribute(new Float32Array(places.length * 3), 3)
  position.setUsage(THREE.DynamicDrawUsage)
  normal.setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  // Room for every wave, so it need not be measured again.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(LONG / 2, FLAG_TOP - HIGH / 2, 0), LONG)

  const n = new THREE.Vector3()
  function wave(time: number) {
    places.forEach(([u, v], i) => {
      // Ripples run away from the pole and grow on the way. The lower edge lags behind.
      const phase = u * 7.6 - time * 4.2 + v * 0.9
      const deep = 0.2 * u ** 0.7
      const sag = 0.16 * u * u + 0.03 * u * Math.sin(phase * 0.5)
      position.setXYZ(i, 0.05 + u * LONG * 0.96, FLAG_TOP - v * HIGH - sag, Math.sin(phase) * deep)
      n.set((-Math.cos(phase) * 7.6 * deep) / LONG, (Math.cos(phase) * 0.9 * deep) / HIGH, 1).normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    })
    position.needsUpdate = true
    normal.needsUpdate = true
  }
  wave(0)
  return { geometry, wave }
}
