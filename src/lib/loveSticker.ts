import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { merged, tinted } from './parts'
import { mulberry32 } from './space'

/** What is written in the notebook: the left page, then the right. */
export const STICKER_LINES = [
  ['Made with', 'love', 'Esther (THHS)'],
  ['for Payap', 'University', '- by Issac'],
] as const

/** One page: A5 upright, at the model's scale. */
export const PAGE = { wide: 54, deep: 76 }
/** How high the stack of pages lies. */
const STACK = 2.2
/** Rings of wire in the binding, evenly spaced along it. */
const RINGS = 24
/** Pixels to one unit of the model. */
const FINE = 16
const HAND = '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive'
const INK = '#2b4172'
const RED = '#b8404a'

type Ctx = CanvasRenderingContext2D

const ringAt = (i: number) => -PAGE.deep / 2 + 3 + (i * (PAGE.deep - 6)) / (RINGS - 1)

/** How high an open page is, `out` from the binding (0) to its outer edge (1). */
const pageHeight = (out: number) => STACK + 0.1 + 2 * Math.sin(Math.min(1, out * 2.2) * Math.PI * 0.5) * (1 - out * 0.75)

/** Strokes a pen line through the points, not quite straight. */
function pen(ctx: Ctx, points: [number, number][], random: () => number) {
  ctx.beginPath()
  points.forEach(([x, y], i) => {
    const px = x + (random() - 0.5) * 4
    const py = y + (random() - 0.5) * 4
    if (i) ctx.lineTo(px, py)
    else ctx.moveTo(px, py)
  })
  ctx.stroke()
}

/** A heart drawn with a red pen and shaded with a few quick strokes. */
function doodle(ctx: Ctx, x: number, y: number, size: number, random: () => number) {
  const r = size / 2
  const outline = new Path2D()
  outline.moveTo(x, y + r * 0.9)
  outline.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.8, y - r * 1.2, x, y - r * 0.4)
  outline.bezierCurveTo(x + r * 0.8, y - r * 1.2, x + r * 1.5, y - r * 0.1, x + r * 0.1, y + r)
  ctx.strokeStyle = RED
  ctx.lineWidth = 3
  ctx.save()
  ctx.clip(outline)
  for (let d = -size; d < size; d += 13) pen(ctx, [[x + d - r, y + r], [x + d + r, y - r]], random)
  ctx.restore()
  ctx.lineWidth = 5
  ctx.stroke(outline)
}

/** The chapel, sketched as a student might. */
function sketch(ctx: Ctx, x: number, y: number, random: () => number) {
  ctx.strokeStyle = '#59606a'
  ctx.lineWidth = 3
  pen(ctx, [[x - 100, y], [x - 34, y - 58], [x + 34, y - 58], [x + 100, y], [x - 100, y]], random)
  pen(ctx, [[x - 22, y - 58], [x, y - 150], [x + 22, y - 58]], random)
  pen(ctx, [[x, y - 150], [x, y - 174]], random)
  pen(ctx, [[x - 10, y - 164], [x + 10, y - 164]], random)
  pen(ctx, [[x - 82, y], [x - 82, y + 62], [x + 82, y + 62], [x + 82, y]], random)
  pen(ctx, [[x - 16, y + 62], [x - 16, y + 20], [x + 16, y + 20], [x + 16, y + 62]], random)
  for (const s of [-58, -36, 36, 58]) pen(ctx, [[x + s, y + 18], [x + s, y + 46]], random)
  pen(ctx, [[x - 130, y + 64], [x + 130, y + 62]], random)
}

/** A ruled page with its margin, punched holes, and its share of the writing. */
function createPageTexture(left: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  const [w, h] = [PAGE.wide * FINE, PAGE.deep * FINE]
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  const random = mulberry32(left ? 11 : 12)
  ctx.fillStyle = '#f4efe1'
  ctx.fillRect(0, 0, w, h)
  // The grain of the paper.
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = random() < 0.5 ? 'rgba(120, 100, 70, 0.09)' : 'rgba(255, 255, 255, 0.3)'
    ctx.fillRect(random() * w, random() * h, 2, 2)
  }
  /** Turns a distance from the binding into one across the picture. */
  const from = (d: number) => (left ? w - d : d)
  const shade = ctx.createLinearGradient(from(0), 0, from(120), 0)
  shade.addColorStop(0, 'rgba(70, 55, 35, 0.3)')
  shade.addColorStop(1, 'rgba(70, 55, 35, 0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)

  const rule = h / 17
  const head = rule * 2
  ctx.fillStyle = 'rgba(122, 160, 190, 0.55)'
  for (let y = head; y < h - rule / 2; y += rule) ctx.fillRect(0, y, w, 2)
  ctx.fillStyle = 'rgba(205, 110, 105, 0.55)'
  ctx.fillRect(from(92), 0, 2, h)
  ctx.fillStyle = '#4a4136'
  for (let i = 0; i < RINGS; i++) {
    ctx.beginPath()
    ctx.arc(from(24), h / 2 + ringAt(i) * FINE, 7, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.textBaseline = 'alphabetic'
  const margin = left ? 46 : 120
  /** A line of writing from the margin, sitting on the rule numbered `on`. */
  const write = (words: string, on: number, size: number, color: string, indent = 0) => {
    ctx.font = `700 ${size}px ${HAND}`
    ctx.fillStyle = color
    ctx.save()
    ctx.translate(margin + indent, head + rule * on)
    ctx.rotate((random() - 0.6) * 0.03)
    ctx.fillText(words, 0, -4)
    ctx.restore()
  }
  if (left) {
    const [made, love, whom] = STICKER_LINES[0]
    write(made, 3, 124, INK)
    write(love, 5, 150, RED, 130)
    write(whom, 7, 88, INK, 76)
    doodle(ctx, w * 0.45, head + rule * 9, 230, random)
  } else {
    const [place, name, by] = STICKER_LINES[1]
    write(place, 3, 118, INK)
    write(name, 5, 118, INK)
    write(by, 7, 84, INK, 190)
    sketch(ctx, w * 0.56, head + rule * 10.5, random)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** An open leaf: it dips into the binding, rises, and lies down towards its outer edge. */
function createLeaf(left: boolean): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(PAGE.wide - 1.2, PAGE.deep, 12, 10).rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i) / (PAGE.wide - 1.2) + 0.5
    /** From the binding to the outer edge. */
    const out = left ? 1 - across : across
    const near = position.getZ(i) / PAGE.deep + 0.5
    // The near outer corner curls up.
    const corner = Math.max(0, out + near - 1.55) / 0.45
    position.setY(i, pageHeight(out) + corner * corner * 3.5)
  }
  geometry.translate(((left ? -1 : 1) * (PAGE.wide + 1.2)) / 2, 0, 0)
  geometry.computeVertexNormals()
  return geometry
}

/** The card cover, the pages under the open ones, and the wire that binds them. */
function createBinding(): THREE.BufferGeometry {
  const { wide, deep } = PAGE
  const cover = tinted(new RoundedBoxGeometry(wide * 2 + 3, 0.7, deep + 2, 1, 0.3).translate(0, 0.35, 0), '#31465a')
  const stacks = [-1, 1].flatMap((s) =>
    // Three thin blocks, a little out of line, so the edges read as many leaves.
    [0, 1, 2].map((i) =>
      tinted(
        new THREE.BoxGeometry(wide - 1.2 - i * 0.25, 0.45, deep - i * 0.3).translate((s * (wide + 1.2)) / 2, 0.95 + i * 0.5, 0),
        i % 2 ? '#d9d0ba' : '#ece5d2',
      ),
    ),
  )
  // Only the upper half of each ring: the pages hide the rest.
  const rings = Array.from({ length: RINGS }, (_, i) =>
    tinted(new THREE.TorusGeometry(1.9, 0.2, 4, 8, Math.PI).translate(0, STACK, ringAt(i)), '#9aa1a6'),
  )
  return merged([cover, ...stacks, ...rings])
}

export function createNotebook() {
  return {
    binding: createBinding(),
    pages: [true, false].map((left) => ({ geometry: createLeaf(left), texture: createPageTexture(left) })),
  }
}
