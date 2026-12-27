import * as THREE from 'three'

/** What the sticker says, line by line. */
export const STICKER_LINES = ['Made with love for Payap University', 'by Issac'] as const

/** Size at the model's scale. */
const W = 98
const D = 29
const THICK = 0.7
const BEVEL = 0.35
const CORNER = 11
/** Pixels to one unit of the model. */
const FINE = 20

const FACE = '#1f5a66'
const FONT = '"Mitr", "Anuphan Variable", sans-serif'

/** Heart as wide as `size`, centred on x and y. */
function heart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const r = size / 2
  ctx.beginPath()
  ctx.moveTo(x, y + r * 0.9)
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.8, y - r * 1.2, x, y - r * 0.4)
  ctx.bezierCurveTo(x + r * 0.8, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9)
  ctx.fill()
}

function draw(ctx: CanvasRenderingContext2D) {
  const w = W * FINE
  const h = D * FINE
  const rim = 1.5 * FINE
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = FACE
  ctx.beginPath()
  ctx.roundRect(rim, rim, w - 2 * rim, h - 2 * rim, CORNER * FINE - rim)
  ctx.fill()

  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const [first, second] = STICKER_LINES
  ctx.font = `400 100px ${FONT}`
  // As large as fits between the round ends.
  const size = Math.min(118, (100 * (w - 9 * FINE)) / ctx.measureText(first).width)
  ctx.font = `400 ${size}px ${FONT}`
  ctx.fillText(first, w / 2, h * 0.36)
  ctx.fillText(second, w / 2, h * 0.68)
  const reach = ctx.measureText(second).width / 2 + size * 0.75
  heart(ctx, w / 2 - reach, h * 0.67, size * 0.66)
  heart(ctx, w / 2 + reach, h * 0.67, size * 0.66)
}

/** Picture for the sticker's face. `onRedraw` runs once more when the lettering's own font has arrived. */
export function createStickerTexture(onRedraw: () => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = W * FINE
  canvas.height = D * FINE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  document.fonts.load(`400 100px ${FONT}`, STICKER_LINES.join('')).then(
    () => {
      draw(ctx)
      texture.needsUpdate = true
      onRedraw()
    },
    () => {
      // The lettering stays in the device's own font.
    },
  )
  return texture
}

/** Thick vinyl with round corners, lying flat with its underside at y = 0. */
export function createStickerGeometry(): THREE.BufferGeometry {
  const w = W / 2 - BEVEL
  const d = D / 2 - BEVEL
  const r = CORNER - BEVEL
  const outline = new THREE.Shape()
  outline.absarc(w - r, d - r, r, 0, Math.PI / 2)
  outline.absarc(-w + r, d - r, r, Math.PI / 2, Math.PI)
  outline.absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5)
  outline.absarc(w - r, -d + r, r, Math.PI * 1.5, Math.PI * 2)
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: THICK,
    bevelSize: BEVEL,
    bevelThickness: BEVEL,
    bevelSegments: 3,
    curveSegments: 16,
  })
  // The picture is laid on from above, so the sides take the white of its rim.
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / W + 0.5, position.getY(i) / D + 0.5)
  return geometry.translate(0, 0, BEVEL).rotateX(-Math.PI / 2)
}
