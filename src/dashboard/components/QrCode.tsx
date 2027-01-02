import { encodeQr } from '../lib/qr'
import './QrCode.css'

/** An address as a code to point a phone at. */
export function QrCode({ text, label, testId }: { text: string; label: string; testId: string }) {
  const { size, data } = encodeQr(text)
  return (
    <svg className="qr-code" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={label} data-testid={testId}>
      <path className="qr-code__squares" d={data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')} />
    </svg>
  )
}
