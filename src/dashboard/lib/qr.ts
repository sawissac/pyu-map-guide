import { encode } from 'uqr'

/** How wide a downloaded picture is at least, in pixels. Enough for a poster. */
const WIDE = 1600

/** The squares of a code, with the white edge of four that readers need. It still reads with a seventh of it dirty or torn. */
export const encodeQr = (text: string) => encode(text, { ecc: 'M', border: 4 })

/** Saves the code of an address as a picture. */
export async function downloadQr(text: string, name: string) {
  const { size, data } = encodeQr(text)
  // Whole pixels for each square, so that its edges stay sharp.
  const step = Math.ceil(WIDE / size)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * step
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('The picture could not be made.')
  pen.fillStyle = '#ffffff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = '#090d12'
  data.forEach((row, y) => row.forEach((dark, x) => dark && pen.fillRect(x * step, y * step, step, step)))
  const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!picture) throw new Error('The picture could not be made.')
  const url = URL.createObjectURL(picture)
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}.png`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
