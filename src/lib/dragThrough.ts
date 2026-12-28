import { useMemo, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { DRAG_LIMIT } from './space'

type Flat = RefObject<{ surface: () => HTMLElement | null } | null>

/** What lies under the markers and takes drags and wheel turns: the flat map while it shows, and the model otherwise. */
export const mapUnder = (flat: Flat) => flat.current?.surface() ?? document.querySelector('canvas')

/**
 * Lets a drag that starts on a marker move the map under it. A press that stays put is still the marker's own; once it
 * travels, the map gets it from where it began.
 */
export function useDragThrough(flat: Flat) {
  return useMemo(() => {
    let dragged = false
    return {
      onPointerDown: ({ nativeEvent: start }: ReactPointerEvent) => {
        dragged = false
        // The window hears a quick drag even after it has left the marker.
        const watch = new AbortController()
        const options = { capture: true, signal: watch.signal }
        const finish = (event: PointerEvent) => {
          if (event.pointerId === start.pointerId) watch.abort()
        }
        const follow = (event: PointerEvent) => {
          if (event.pointerId !== start.pointerId) return
          if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) <= DRAG_LIMIT) return
          watch.abort()
          dragged = true
          // From here on the map follows the pointer itself.
          mapUnder(flat)?.dispatchEvent(new PointerEvent('pointerdown', start))
        }
        window.addEventListener('pointermove', follow, options)
        window.addEventListener('pointerup', finish, options)
        window.addEventListener('pointercancel', finish, options)
      },
      // The marker travels with the map, so a mouse is still on it at the end. That is no press.
      onClickCapture: (event: ReactMouseEvent) => {
        if (dragged) event.stopPropagation()
        dragged = false
      },
    }
  }, [flat])
}
