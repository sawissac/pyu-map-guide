import * as THREE from 'three'
import { extentOf } from './chibiExtent'
import { CHIBI_HAIR, CHIBI_TALL, momentOf } from './chibiLooks'
import { chibiPlain } from './chibiMaterial'
import type { ChibiModels } from './chibiModel'
import type { Portrait } from './chibiPortraits'
import { ChibiTroupe } from './chibiTroupe'

/** Width and height of a picture, in pixels. */
const SIZE = 144
/** The camera: how wide it sees, how many radians it looks down, and how far off it is to see just one unit. */
const LENS = 10
const DOWN = 0.14
const AWAY = 0.5 / Math.tan(THREE.MathUtils.degToRad(LENS / 2))
/** How far they are turned to the side, in radians: so that the girl's bow is seen. Lying down they are seen from the side. */
const ASIDE = { up: -0.42, back: -1.65, front: -1.15 }
/** Where a picture down to the shoulders ends, of all their height. */
const SHOULDERS = 0.4
/** The share of the picture they fill. */
const FILL = 0.95

/** From light to the numbers of a screen. */
function develop(light: number) {
  const shown = Math.min(1, Math.max(0, light))
  return 255 * (shown <= 0.0031308 ? shown * 12.92 : 1.055 * shown ** (1 / 2.4) - 0.055)
}

/** Draws one boy or girl at a time, on nothing, and as on the flat map: without evening or weather. */
export class PortraitPainter {
  private readonly gl: THREE.WebGLRenderer
  private readonly models: ChibiModels
  private readonly troupe: ChibiTroupe
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(LENS, 1, AWAY / 2, AWAY * 2)
  private readonly sheet = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 })
  private readonly pixels = new Uint16Array(SIZE * SIZE * 4)
  private readonly paper = document.createElement('canvas')

  constructor(gl: THREE.WebGLRenderer, models: ChibiModels) {
    this.gl = gl
    this.models = models
    const everybody = (['boy', 'girl'] as const).flatMap((who) => Array.from({ length: CHIBI_HAIR }, (_, hair) => ({ who, hair })))
    this.troupe = new ChibiTroupe(models, everybody, { near: 1, middle: 1 })
    // They stand on nothing.
    this.troupe.shade.removeFromParent()
    this.scene.add(this.troupe.group)
    this.camera.position.set(0, Math.sin(DOWN) * AWAY, Math.cos(DOWN) * AWAY)
    this.camera.lookAt(0, 0, 0)
    this.camera.updateMatrixWorld()
    this.paper.width = this.paper.height = SIZE
  }

  draw({ move, crop, ...look }: Portrait): string {
    const { gl, sheet, camera, pixels } = this
    const model = this.models[look.who]
    const box = extentOf(model, look.hair, move).box.clone()
    if (crop === 'bust') box.min.y = SHOULDERS * CHIBI_TALL
    const turn = move === 'Lie' ? ASIDE.back : move === 'Tummy' ? ASIDE.front : ASIDE.up * (crop === 'bust' ? 0.6 : 1)

    // As large as fits, and in the middle.
    const middle = box.getCenter(new THREE.Vector3()).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
    let reach = 0
    for (let corner = 0; corner < 8; corner++) {
      const at = new THREE.Vector3(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z)
      at.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).sub(middle).applyQuaternion(camera.quaternion.clone().invert())
      reach = Math.max(reach, Math.abs(at.x), Math.abs(at.y))
    }
    const size = FILL / (2 * reach)
    const figure = { look, move, turn, tall: size * CHIBI_TALL, time: momentOf(move) * model.moves[move].seconds, at: middle.multiplyScalar(-size) }
    this.troupe.show([figure], camera, 1e5, () => true)

    // The map is drawn right after, and must not notice.
    const plain = chibiPlain.value
    const target = gl.getRenderTarget()
    const clear = gl.getClearColor(new THREE.Color())
    const alpha = gl.getClearAlpha()
    const shadowsDue = gl.shadowMap.needsUpdate
    try {
      chibiPlain.value = 1
      gl.shadowMap.needsUpdate = false
      gl.setRenderTarget(sheet)
      gl.setClearColor('#000000', 0)
      gl.clear()
      gl.render(this.scene, camera)
      gl.readRenderTargetPixels(sheet, 0, 0, SIZE, SIZE, pixels)
    } finally {
      chibiPlain.value = plain
      gl.setClearColor(clear, alpha)
      gl.setRenderTarget(target)
      gl.shadowMap.needsUpdate = shadowsDue
    }

    const pen = this.paper.getContext('2d', { willReadFrequently: true })
    if (!pen) return ''
    const picture = pen.createImageData(SIZE, SIZE)
    const half = THREE.DataUtils.fromHalfFloat
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        // The graphics card counts its rows from the bottom.
        const from = ((SIZE - 1 - y) * SIZE + x) * 4
        const to = (y * SIZE + x) * 4
        const cover = half(pixels[from + 3])
        if (cover <= 0) continue
        for (let i = 0; i < 3; i++) picture.data[to + i] = develop(half(pixels[from + i]) / cover)
        picture.data[to + 3] = Math.min(1, cover) * 255
      }
    }
    pen.putImageData(picture, 0, 0)
    return this.paper.toDataURL('image/webp', 0.92)
  }

  dispose() {
    this.troupe.dispose()
    this.sheet.dispose()
  }
}
