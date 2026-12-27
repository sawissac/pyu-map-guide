import './Confetti.css'

const COLORS = ['#1a73e8', '#ffd02e', '#e4572e', '#74a83c', '#8465b8']

/** Set once, so every burst is the same shape: no two pieces fly the same way. */
const PIECES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.21
  const reach = 2.6 + ((i * 7) % 5) * 0.55
  return {
    id: i,
    color: COLORS[i % COLORS.length],
    x: `${(Math.cos(angle) * reach).toFixed(2)}rem`,
    y: `${(Math.sin(angle) * reach - 1.4).toFixed(2)}rem`,
    turn: `${(i % 2 ? 1 : -1) * (180 + ((i * 53) % 240))}deg`,
  }
})

/** One small burst around the middle of its parent. */
export function Confetti() {
  return (
    <span className="confetti" aria-hidden="true">
      {PIECES.map(({ id, color, x, y, turn }) => (
        <span
          key={id}
          className="confetti__piece"
          style={{ background: color, '--confetti-x': x, '--confetti-y': y, '--confetti-turn': turn } as React.CSSProperties}
        />
      ))}
    </span>
  )
}
