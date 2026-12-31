import { IconRotateClockwise2 } from '@tabler/icons-react'
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { changeSticker, chooseSticker, useStickers, type Sticker } from '../lib/stickers'
import './StickerBoard.css'

/** How far an arrow key moves one, in shares of the frame. */
const STEP = 0.02
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

type Point = { x: number; y: number }
type Grip = {
  id: number
  /** By the handle at its corner, which turns and sizes it about its middle. */
  handle: boolean
  /** Where the fingers were when the grip last changed, and the sticker then. */
  from: Point[]
  was: Sticker
}

const placeOf = ({ x, y, size, turn, shape }: Sticker) => ({ '--x': x, '--y': y, '--size': size, '--shape': shape, '--turn': `${turn}deg` }) as CSSProperties

const between = ([a, b]: Point[]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, long: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), turn: Math.atan2(b.y - a.y, b.x - a.x) })
const degrees = (radians: number) => (radians * 180) / Math.PI

type StickerBoardProps = {
  /** Whether they can be moved. If not, they are only seen, and drags go to the camera under them. */
  open: boolean
}

/** The stickers on the frame, as they will be on the picture. */
export function StickerBoard({ open }: StickerBoardProps) {
  const { stickers, chosenId } = useStickers()
  const board = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, Point>())
  const grip = useRef<Grip | null>(null)
  const chosen = open ? stickers.find(({ id }) => id === chosenId) : undefined

  // A wheel over the chosen one sizes it. Not passive, or a pinch on a trackpad would zoom the page.
  useEffect(() => {
    const node = board.current
    if (!node || !open || !chosen) return
    const wheel = (event: WheelEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest(`[data-sticker="${chosen.id}"]`)) return
      event.preventDefault()
      event.stopPropagation()
      changeSticker(chosen.id, { size: chosen.size * Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * (event.ctrlKey ? 0.01 : 0.003)) })
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [open, chosen])

  const take = (sticker: Sticker, handle: boolean) => {
    grip.current = { id: sticker.id, handle, from: [...fingers.current.values()].slice(0, 2), was: sticker }
  }

  const press = (event: PointerEvent, sticker: Sticker, handle = false) => {
    if (event.button !== 0) return
    event.stopPropagation()
    // Another finger, wherever it lands on the stickers, joins the first.
    const held = fingers.current.size ? stickers.find(({ id }) => id === grip.current?.id) : undefined
    event.currentTarget.setPointerCapture(event.pointerId)
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (!held) chooseSticker(sticker.id)
    take(held ?? sticker, handle && !held)
  }

  const move = (event: PointerEvent) => {
    const box = board.current?.getBoundingClientRect()
    if (!fingers.current.has(event.pointerId) || !grip.current || !box) return
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const { id, handle, from, was } = grip.current
    const now = [...fingers.current.values()].slice(0, 2)
    if (handle || now.length > 1) {
      const middle = { x: box.left + was.x * box.width, y: box.top + was.y * box.height }
      const a = between(handle ? [middle, from[0]] : from)
      const b = between(handle ? [middle, now[0]] : now)
      changeSticker(id, {
        size: (was.size * b.long) / a.long,
        turn: was.turn + degrees(b.turn - a.turn),
        ...(!handle && { x: was.x + (b.x - a.x) / box.width, y: was.y + (b.y - a.y) / box.height }),
      })
    } else changeSticker(id, { x: was.x + (now[0].x - from[0].x) / box.width, y: was.y + (now[0].y - from[0].y) / box.height })
  }

  const lift = (event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return
    const held = stickers.find(({ id }) => id === grip.current?.id)
    if (held && fingers.current.size) take(held, false)
    else grip.current = null
  }

  const nudge = (event: KeyboardEvent, { id, x, y }: Sticker) => {
    const way = ARROWS[event.key]
    if (!way) return
    // Or the camera would go along.
    event.preventDefault()
    event.stopPropagation()
    changeSticker(id, { x: x + way[0] * STEP, y: y + way[1] * STEP })
  }

  const hold = { onPointerMove: move, onPointerUp: lift, onPointerCancel: lift }

  return (
    <div ref={board} className={open ? 'sticker-board sticker-board--open' : 'sticker-board'} data-testid="sticker-board-content">
      <div className="sticker-board__sheet">
        {stickers.map((sticker) => (
          <button
            key={sticker.id}
            type="button"
            className="sticker-board__sticker"
            style={placeOf(sticker)}
            aria-label={`${sticker.label} sticker`}
            aria-pressed={sticker.id === chosen?.id}
            disabled={!open}
            data-sticker={sticker.id}
            data-testid={`sticker-board-item-${sticker.id}`}
            onPointerDown={(event) => press(event, sticker)}
            {...hold}
            onFocus={() => chooseSticker(sticker.id)}
            onKeyDown={(event) => nudge(event, sticker)}
          >
            <img className="sticker-board__art" src={sticker.art} alt="" draggable={false} />
          </button>
        ))}
      </div>
      {chosen && (
        <div className="sticker-board__hold" style={placeOf(chosen)}>
          <span className="sticker-board__handle" data-testid="sticker-board-handle" onPointerDown={(event) => press(event, chosen, true)} {...hold}>
            <IconRotateClockwise2 className="sticker-board__icon" stroke={2} aria-hidden="true" />
          </span>
        </div>
      )}
    </div>
  )
}
