import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { merged, tinted } from './parts'

/** What the top book's cover says, line by line. */
export const BOOK_LINES = ['Payap', 'University', 'Campus Guide'] as const

type Book = { width: number; depth: number; thick: number; cloth: string; ribbon?: string }

/** Two hardbacks, sizes at the model's scale. The spines are on the left. */
export const TOP_BOOK: Book = { width: 62, depth: 88, thick: 9, cloth: '#9c3f2c', ribbon: '#e0a02c' }
export const LOWER_BOOK: Book = { width: 68, depth: 94, thick: 11, cloth: '#27506b' }

/** Thickness of the boards. */
const BOARD = 1.2
/** How far the boards reach past the pages. */
const LIP = 1.6
/** Pixels to one unit of the model. */
const FINE = 16

const GILT = '#f0d9a4'
const FONT = '"Mitr", "Anuphan Variable", sans-serif'

/** The printed part of the top book's cover, which leaves the rounded edge of the board clear. */
const FACE_W = TOP_BOOK.width - 3
const FACE_D = TOP_BOOK.depth - 3

function draw(ctx: CanvasRenderingContext2D) {
  const w = FACE_W * FINE
  const h = FACE_D * FINE
  ctx.fillStyle = TOP_BOOK.cloth
  ctx.fillRect(0, 0, w, h)
  // The groove where the cover folds open.
  ctx.fillStyle = 'rgb(0 0 0 / 0.22)'
  ctx.fillRect(5 * FINE, 0, 0.9 * FINE, h)

  const left = 9 * FINE
  const inset = 3 * FINE
  ctx.strokeStyle = GILT
  ctx.lineWidth = 0.5 * FINE
  ctx.strokeRect(left, inset, w - left - inset, h - 2 * inset)

  const middle = (left + w - inset) / 2
  ctx.fillStyle = GILT
  // A map pin.
  const r = 6.5 * FINE
  const pin = h * 0.24
  ctx.beginPath()
  ctx.arc(middle, pin, r, Math.PI * 0.85, Math.PI * 2.15)
  ctx.lineTo(middle, pin + r * 2.1)
  ctx.closePath()
  ctx.arc(middle, pin, r * 0.42, 0, Math.PI * 2)
  ctx.fill('evenodd')

  // The lettering is low on the cover, as the view from above leaves out the top.
  const [first, second, third] = BOOK_LINES
  const room = w - left - inset - 6 * FINE
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `500 ${8.2 * FINE}px ${FONT}`
  ctx.fillText(first, middle, h * 0.54, room)
  ctx.fillText(second, middle, h * 0.65, room)
  ctx.fillRect(middle - 7 * FINE, h * 0.735, 14 * FINE, 0.4 * FINE)
  ctx.font = `400 ${5.4 * FINE}px ${FONT}`
  ctx.fillText(third, middle, h * 0.81, room)
}

/** Picture for the cover. `onRedraw` runs once more when the lettering's own font has arrived. */
export function createCoverTexture(onRedraw: () => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = FACE_W * FINE
  canvas.height = FACE_D * FINE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  Promise.all([500, 400].map((weight) => document.fonts.load(`${weight} 100px ${FONT}`, BOOK_LINES.join('')))).then(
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

/** The printed cover, lying just on top of the upper board. */
export function createCoverGeometry(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(FACE_W, FACE_D).rotateX(-Math.PI / 2).translate(0, TOP_BOOK.thick + 0.06, 0)
}

/** A closed hardback lying flat, with its underside at y = 0: two boards, a spine, the pages and perhaps a ribbon. */
export function createBookGeometry({ width, depth, thick, cloth, ribbon }: Book): THREE.BufferGeometry {
  const board = (y: number) => tinted(new RoundedBoxGeometry(width, BOARD, depth, 2, 0.5).translate(0, y, 0), cloth)
  const parts = [
    board(BOARD / 2),
    board(thick - BOARD / 2),
    tinted(new RoundedBoxGeometry(2.4, thick, depth, 2, 0.9).translate(-width / 2 + 1.2, thick / 2, 0), cloth),
    tinted(
      new RoundedBoxGeometry(width - LIP - 2, thick - 2 * BOARD, depth - 2 * LIP, 1, 0.2).translate((2 - LIP) / 2, thick / 2, 0),
      '#f1e8d2',
    ),
  ]
  // Hangs out at the foot of the pages.
  if (ribbon) parts.push(tinted(new RoundedBoxGeometry(2.2, 0.3, 9, 1, 0.1).translate(14, thick / 2, depth / 2 + 1), ribbon))
  return merged(parts)
}
