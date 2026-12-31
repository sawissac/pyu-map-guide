import * as THREE from 'three'
import { paintMap, SHEET_DENSITY, type Drawn, type Patch } from './paperMap'
import { MAP_H, MAP_W, MAP_X, MAP_Y, SCALE, toWorld } from './space'

/*
 * The flat map in squares, each as sharp as the screen, so that only the part in the picture takes any memory. They lie
 * on the whole drawing, which shows wherever a square is still to come. All of a level are equally sharp, and as the map
 * is zoomed, the squares of the last level stay until those of the next are all there.
 */

/** Pixels along a side of a square. */
const SIDE = 512
/** Levels for each doubling of the sharpness. */
const STEPS = 2
/** How much less sharp than the screen a square may be, which nobody sees. */
const LACK = 0.87
/** Most squares to draw for one frame, so that none takes long. */
const AT_ONCE = 3

export const sameMap = (a: Drawn | null, b: Drawn) =>
  a !== null && a.theme === b.theme && a.landmarks === b.landmarks && a.named === b.named && a.polygons === b.polygons

type Square = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; level: number; column: number; row: number }
type Cells = { west: number; east: number; north: number; south: number }

const densityOf = (level: number) => SHEET_DENSITY * 2 ** (level / STEPS)

/** The squares of a level that a part of the map falls on. */
function cellsOf({ x, y, width, height }: Patch, side: number): Cells {
  const last = (length: number) => Math.ceil(length / side) - 1
  return {
    west: Math.max(0, Math.floor((x - MAP_X) / side)),
    east: Math.min(last(MAP_W), Math.floor((x + width - MAP_X) / side)),
    north: Math.max(0, Math.floor((y - MAP_Y) / side)),
    south: Math.min(last(MAP_H), Math.floor((y + height - MAP_Y) / side)),
  }
}

export class MapSquares {
  readonly group = new THREE.Group()
  private readonly squares = new Map<string, Square>()
  private readonly plane = new THREE.PlaneGeometry(1, 1)
  /** All are drawn on this one, since what the graphics card has got need not be kept here as well. */
  private readonly canvas = document.createElement('canvas')
  private drawn: Drawn | null = null

  private readonly order: number

  /** `order` is when they are drawn within a frame. */
  constructor(order: number) {
    this.order = order
  }

  /** Whether they show this map. */
  shows(drawn: Drawn) {
    return sameMap(this.drawn, drawn)
  }

  /**
   * Draws a few of the squares still missing from a part of the map, the middle first. `density` is how sharp the screen
   * is there, in pixels per reference pixel. Answers whether more are missing.
   */
  fill(gl: THREE.WebGLRenderer, drawn: Drawn, patch: Patch, density: number): boolean {
    if (!this.shows(drawn)) this.clear()
    this.drawn = drawn
    const level = Math.ceil(STEPS * Math.log2((density * LACK) / SHEET_DENSITY))
    const side = SIDE / densityOf(level)
    const cells = cellsOf(patch, side)
    const missing: { column: number; row: number; away: number }[] = []
    for (let row = cells.north; row <= cells.south; row++)
      for (let column = cells.west; column <= cells.east; column++) {
        if (this.squares.has(`${level}/${column}/${row}`)) continue
        const x = MAP_X + (column + 0.5) * side - patch.x - patch.width / 2
        const y = MAP_Y + (row + 0.5) * side - patch.y - patch.height / 2
        missing.push({ column, row, away: Math.hypot(x, y) })
      }
    missing.sort((a, b) => a.away - b.away)
    for (const { column, row } of missing.slice(0, AT_ONCE)) this.add(gl, drawn, level, column, row)
    if (missing.length > AT_ONCE) return true
    this.tidy(level, cells)
    return false
  }

  /** Lets go of them all. */
  clear() {
    for (const key of [...this.squares.keys()]) this.drop(key)
    this.drawn = null
  }

  private add(gl: THREE.WebGLRenderer, drawn: Drawn, level: number, column: number, row: number) {
    const side = SIDE / densityOf(level)
    const [x, y] = [MAP_X + column * side, MAP_Y + row * side]
    // This empties it too.
    this.canvas.width = this.canvas.height = SIDE
    paintMap(this.canvas, { x, y, width: side, height: side }, drawn)
    const map = new THREE.CanvasTexture(this.canvas)
    map.colorSpace = THREE.SRGBColorSpace
    // Shown at about its own size, so it needs no smaller copies of itself.
    map.generateMipmaps = false
    map.minFilter = THREE.LinearFilter
    gl.initTexture(map)
    const mesh = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false }))
    const [worldX, worldZ] = toWorld([x + side / 2, y + side / 2])
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(worldX, 0, worldZ)
    mesh.scale.set(side * SCALE, side * SCALE, 1)
    this.group.add(mesh)
    this.squares.set(`${level}/${column}/${row}`, { mesh, level, column, row })
    // Those of the last level go under the new ones.
    for (const square of this.squares.values()) square.mesh.renderOrder = this.order + (square.level === level ? 0.1 : 0)
  }

  /** Lets go of other levels, and of squares that are more than one away from the picture. */
  private tidy(level: number, { west, east, north, south }: Cells) {
    for (const [key, square] of [...this.squares]) {
      const near = square.column >= west - 1 && square.column <= east + 1 && square.row >= north - 1 && square.row <= south + 1
      if (square.level !== level || !near) this.drop(key)
    }
  }

  private drop(key: string) {
    const square = this.squares.get(key)
    if (!square) return
    this.group.remove(square.mesh)
    square.mesh.material.map?.dispose()
    square.mesh.material.dispose()
    this.squares.delete(key)
  }
}
