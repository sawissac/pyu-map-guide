import { CAMPUS_NAME } from '../data/campus'

/** What goes round a picture: nothing, a white border, or a card with room for a caption, like an instant photo. */
export type Mount = 'none' | 'border' | 'card'

const PAPER = '#fdfbf6'
const INK = '#23343f'
const FAINT = '#7d878d'
/** The map's data asks for it. */
const CREDIT = '© OpenStreetMap contributors'

const captionFont = (size: number) => `700 ${size}px "Zen Maru Gothic", "Anuphan Variable", system-ui, sans-serif`

/** The caption as up to two lines that fit. Thai is written without spaces, so a long run is broken between words. */
function linesOf(pen: CanvasRenderingContext2D, caption: string, room: number): string[] {
  const lines = ['']
  for (const { segment: word } of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(caption.trim())) {
    const last = lines[lines.length - 1]
    if (pen.measureText(last + word).width <= room) lines[lines.length - 1] = last + word
    else lines.push(word.trimStart())
  }
  if (lines.length <= 2) return lines
  let second = lines[1]
  while (second && pen.measureText(`${second}…`).width > room) second = second.slice(0, -1)
  return [lines[0], `${second}…`]
}

function fileName() {
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  const day = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-')
  return `payap-map-${day}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.jpg`
}

/** The picture on its mount, ready to share. Null if it cannot be made. */
export async function mountPicture(picture: HTMLCanvasElement, mount: Mount, caption: string): Promise<File | null> {
  /** Everything round the picture grows with it. */
  const unit = Math.min(picture.width, picture.height) / 1000
  const edge = mount === 'none' ? 0 : Math.round(36 * unit)
  const foot = { none: 0, border: Math.round(64 * unit), card: Math.round(210 * unit) }[mount]
  const sheet = document.createElement('canvas')
  sheet.width = picture.width + edge * 2
  sheet.height = picture.height + edge + foot
  // As in CinemaPipeline.take, a picture is encoded much sooner from here than from the graphics card.
  const pen = sheet.getContext('2d', { willReadFrequently: true })
  if (!pen) return null
  pen.fillStyle = PAPER
  pen.fillRect(0, 0, sheet.width, sheet.height)
  pen.drawImage(picture, edge, edge)

  const small = 18 * unit
  pen.textAlign = 'right'
  pen.font = `500 ${small}px system-ui, sans-serif`
  if (mount === 'none') {
    pen.shadowColor = 'rgb(0 0 0 / 0.6)'
    pen.shadowBlur = 6 * unit
    pen.fillStyle = 'rgb(255 255 255 / 0.8)'
    pen.fillText(CREDIT, sheet.width - small, sheet.height - small)
  } else {
    pen.fillStyle = FAINT
    pen.fillText(CREDIT, sheet.width - edge, sheet.height - 24 * unit)
    pen.textAlign = 'left'
    pen.fillText(CAMPUS_NAME.name, edge, sheet.height - 24 * unit)
  }
  if (mount === 'card' && caption.trim()) {
    const size = 50 * unit
    await document.fonts.load(captionFont(size), caption)
    pen.font = captionFont(size)
    pen.fillStyle = INK
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    const lines = linesOf(pen, caption, picture.width)
    const middle = edge + picture.height + (foot - 42 * unit) / 2
    lines.forEach((line, i) => pen.fillText(line, sheet.width / 2, middle + (i - (lines.length - 1) / 2) * size * 1.35))
  }

  const blob = await new Promise<Blob | null>((done) => sheet.toBlob(done, 'image/jpeg', 0.94))
  return blob && new File([blob], fileName(), { type: 'image/jpeg' })
}

/** Whether this device has a share sheet that takes pictures. */
export const canSharePicture = (file: File) => navigator.canShare?.({ files: [file] }) ?? false

/** Opens the share sheet. Closing it is no problem, so nothing is said of that. */
export async function sharePicture(file: File): Promise<void> {
  try {
    await navigator.share({ files: [file], title: CAMPUS_NAME.name })
  } catch {
    // Closed without sharing.
  }
}

export const canCopyPicture = () => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write

/** A clipboard takes no JPEG. */
async function asPng(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const sheet = document.createElement('canvas')
  sheet.width = image.width
  sheet.height = image.height
  sheet.getContext('2d', { willReadFrequently: true })?.drawImage(image, 0, 0)
  image.close()
  return new Promise((done, fail) => sheet.toBlob((png) => (png ? done(png) : fail(new Error('No picture'))), 'image/png'))
}

/** Puts the picture on the clipboard. False if the browser does not let it. */
export async function copyPicture(file: File): Promise<boolean> {
  try {
    // Handed over before it is ready, or Safari forgets that a press asked for it.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': asPng(file) })])
    return true
  } catch {
    return false
  }
}

export function downloadPicture(file: File) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  // Not at once, or some browsers lose the file.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
