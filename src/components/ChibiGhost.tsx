import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { artOf, chibiStage, type ChibiLike } from '../lib/chibis'
import { ChibiPortrait } from './ChibiPortrait'
import './ChibiGhost.css'

type ChibiGhostProps = {
  like: ChibiLike
  /** Where the pointer was as it was dragged off, in CSS pixels. Null for one that is only picked, and goes along with the mouse. */
  from: { x: number; y: number } | null
}

/** A chibi on its way to the map. Its feet are at the pointer, which is where it will stand. */
export function ChibiGhost({ like, from }: ChibiGhostProps) {
  const node = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const show = (x: number, y: number) => {
      const own = node.current
      if (!own) return
      const stands = chibiStage.canStand?.(x, y) ?? false
      own.style.transform = `translate(${x}px, ${y}px)`
      own.style.opacity = stands ? '1' : from ? '0.5' : '0'
    }
    const follow = (event: PointerEvent) => {
      // A finger that is only picking the spot moves the camera.
      if (from || event.pointerType === 'mouse') show(event.clientX, event.clientY)
    }
    if (from) show(from.x, from.y)
    window.addEventListener('pointermove', follow)
    return () => window.removeEventListener('pointermove', follow)
  }, [from])

  // On the page itself, as the tray it comes from is cut off at its edges.
  return createPortal(
    <div ref={node} className="chibi-ghost" aria-hidden="true">
      {like.solid ? (
        <ChibiPortrait className="chibi-ghost__picture" portrait={{ who: like.who, ...like.solid, crop: 'whole' }} />
      ) : (
        <img className={like.flipped ? 'chibi-ghost__picture chibi-ghost__picture--flipped' : 'chibi-ghost__picture'} src={artOf(like.who, like.pose)} alt="" />
      )}
    </div>,
    document.body,
  )
}
