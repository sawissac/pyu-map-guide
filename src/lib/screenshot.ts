import { CAMPUS_NAME } from '../data/campus'

let waiting: ((picture: Blob | null) => void) | null = null

/** Asks for a picture of the next frame drawn. Null if it cannot be made. */
export function askForPicture(): Promise<Blob | null> {
  return new Promise((done) => {
    waiting = done
  })
}

/**
 * Makes the picture asked for, if any, cut square from the middle. Call right after a frame is drawn: the drawing is
 * gone once the browser has shown it.
 */
export function developPicture(source: HTMLCanvasElement) {
  if (!waiting) return
  const done = waiting
  waiting = null
  const side = Math.min(source.width, source.height)
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = side
  const pen = sheet.getContext('2d')
  if (!pen) return done(null)
  pen.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, side, side)
  sheet.toBlob(done, 'image/png')
}

/**
 * The card the picture is put on, like an instant photo: the square picture, and the memo under it. 4 wide to 5 high,
 * which a Facebook post shows whole.
 */
const CARD = { wide: 1080, high: 1350, edge: 60, paper: '#fdfbf6', ink: '#23343f', faint: '#8b9499' }
const MEMO_SIZE = 56
const MEMO_FONT = `400 ${MEMO_SIZE}px Mitr, system-ui, sans-serif`
const CREDIT_FONT = '500 24px system-ui, sans-serif'

/** The memo as up to two lines that fit. Thai is written without spaces, so a long run is broken between letters. */
function linesOf(pen: CanvasRenderingContext2D, memo: string, room: number): string[] {
  const lines = ['']
  for (const part of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(memo.trim())) {
    const word = part.segment
    const last = lines[lines.length - 1]
    if (pen.measureText(last + word).width <= room) lines[lines.length - 1] = last + word
    else lines.push(word.trimStart())
  }
  if (lines.length <= 2) return lines
  let second = lines[1]
  while (second && pen.measureText(`${second}…`).width > room) second = second.slice(0, -1)
  return [lines[0], `${second}…`]
}

/** The card with its memo, ready to share. Null if it cannot be made. */
export async function makeCard(picture: Blob, memo: string): Promise<File | null> {
  const { wide, high, edge, paper, ink, faint } = CARD
  const [image] = await Promise.all([createImageBitmap(picture), document.fonts.load(MEMO_FONT, memo || ' ')])
  const sheet = document.createElement('canvas')
  sheet.width = wide
  sheet.height = high
  const pen = sheet.getContext('2d')
  if (!pen) return null
  pen.fillStyle = paper
  pen.fillRect(0, 0, wide, high)
  const side = wide - edge * 2
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(image, edge, edge, side, side)
  image.close()

  // The memo sits in the middle of the space between the picture and the small print.
  const top = edge + side
  const bottom = high - edge - 36
  pen.font = MEMO_FONT
  pen.fillStyle = ink
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  const lines = linesOf(pen, memo, side)
  const gap = MEMO_SIZE * 1.4
  lines.forEach((line, i) => pen.fillText(line, wide / 2, (top + bottom) / 2 + (i - (lines.length - 1) / 2) * gap))

  // The map's name, and the credit its data asks for.
  pen.font = CREDIT_FONT
  pen.fillStyle = faint
  pen.textBaseline = 'alphabetic'
  pen.textAlign = 'left'
  pen.fillText(`${CAMPUS_NAME.name} · ${CAMPUS_NAME.tagline}`, edge, high - edge * 0.6)
  pen.textAlign = 'right'
  pen.fillText('© OpenStreetMap contributors', wide - edge, high - edge * 0.6)

  const card = await new Promise<Blob | null>((done) => sheet.toBlob(done, 'image/jpeg', 0.92))
  if (!card) return null
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  const name = `payap-map-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.jpg`
  return new File([card], name, { type: 'image/jpeg' })
}

/** Whether this device has a share sheet that takes pictures. */
export const canSharePicture = (file: File) => navigator.canShare?.({ files: [file] }) ?? false

/** Opens the share sheet. False if it was closed, or could not be opened. */
export async function sharePicture(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file], title: `${CAMPUS_NAME.name} · ${CAMPUS_NAME.tagline}` })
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
