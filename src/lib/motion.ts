import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/** How long and along which curve things move, as set by the tokens in index.css. With reduced motion, the time is 0. */
function timing(time: '--quick' | '--steady'): { duration: number; easing: string } {
  const tokens = getComputedStyle(document.documentElement)
  return { duration: (parseFloat(tokens.getPropertyValue(time)) || 0) * 1000, easing: tokens.getPropertyValue('--settle').trim() || 'ease-out' }
}

type Size = { width: number; height: number }

const sizeOf = (node: HTMLElement): Size => ({ width: node.offsetWidth, height: node.offsetHeight })

/**
 * Grows or shrinks a box from the size it had to the size it has now, each time `state` changes. A size of auto cannot
 * change smoothly by itself. While `state` is null the box is not in view, and nothing moves.
 */
export function useMorph(box: RefObject<HTMLElement | null>, state: string | null): void {
  const size = useRef<Size | null>(null)
  const shown = useRef(state)
  const running = useRef<Animation | null>(null)

  useLayoutEffect(() => {
    const node = box.current
    const before = shown.current
    shown.current = state
    if (!node || before === state) return
    // Caught half way, it goes on from there.
    const from = running.current ? sizeOf(node) : size.current
    running.current?.cancel()
    running.current = null
    const to = sizeOf(node)
    size.current = to
    if (before === null || state === null || !from || (from.width === to.width && from.height === to.height)) return
    const { duration, easing } = timing('--steady')
    if (duration === 0) return
    const frame = ({ width, height }: Size) => ({ width: `${width}px`, height: `${height}px`, overflow: 'clip' })
    const animation = node.animate([frame(from), frame(to)], { duration, easing })
    running.current = animation
    animation.onfinish = () => {
      if (running.current === animation) running.current = null
    }
  }, [box, state])

  useEffect(() => {
    if (!box.current) return
    const node = box.current
    const observer = new ResizeObserver(() => {
      if (!running.current) size.current = sizeOf(node)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      running.current?.cancel()
      running.current = null
    }
  }, [box])
}

/** Sinks a dialog out of sight, before it is closed. Resolves at once with reduced motion. */
export async function sinkAway(dialog: HTMLDialogElement | null): Promise<void> {
  const { duration, easing } = timing('--quick')
  if (!dialog || duration === 0) return
  const timed = { duration, easing, fill: 'forwards' } as const
  dialog.animate({ opacity: 0, translate: '0 0.75rem', scale: 0.97 }, timed)
  dialog.animate({ opacity: 0 }, { ...timed, pseudoElement: '::backdrop' })
  // By the clock, as a page in the background may never finish an animation.
  await new Promise((resolve) => setTimeout(resolve, duration))
}

/**
 * Folds a row of a list to nothing, sliding it out, or lets it in the same way. The rows below follow. It stays folded
 * until the animation is cancelled. `waits` leaves time for the list itself to come in first.
 */
export function foldRow(row: HTMLElement, way: 'out' | 'in', waits = false): Animation {
  const { duration, easing } = timing('--steady')
  const gap = parseFloat(row.parentElement ? getComputedStyle(row.parentElement).rowGap : '') || 0
  const open = { height: `${row.offsetHeight}px`, marginBottom: '0px', opacity: 1, translate: '0 0', overflow: 'clip' }
  const aside = { height: `${row.offsetHeight}px`, marginBottom: '0px', opacity: 0, translate: '1.5rem 0', overflow: 'clip', offset: 0.45 }
  const shut = { height: '0px', marginBottom: `${-gap}px`, opacity: 0, translate: '1.5rem 0', overflow: 'clip' }
  const frames = way === 'out' ? [open, aside, shut] : [shut, { ...aside, offset: 0.55 }, open]
  // Eased by halves: first it slides out, then the gap closes.
  return row.animate(
    frames.map((frame) => ({ ...frame, easing })),
    { duration, delay: waits ? duration : 0, fill: way === 'out' ? 'both' : 'backwards' },
  )
}
