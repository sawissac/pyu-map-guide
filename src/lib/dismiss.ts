import { useEffect, type RefObject } from 'react'

type Dismissable = {
  /** A press anywhere outside this closes it. */
  root: RefObject<HTMLElement | null>
  /** What opens it, and gets the focus back. */
  button: RefObject<HTMLElement | null>
  /** What opens. */
  box: RefObject<HTMLElement | null>
}

/** Closes something that is open beside its button, on a press elsewhere or on Escape. `close` must stay the same function. */
export function useDismiss(open: boolean, close: () => void, { root, button, box }: Dismissable): void {
  useEffect(() => {
    if (!open) return
    const opener = button.current
    const opened = box.current
    const press = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close()
    }
    // Before anything else hears it, so that Escape closes this alone.
    const leave = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('keydown', leave, true)
    return () => {
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('keydown', leave, true)
      // What had the focus goes with the box.
      if (document.activeElement === document.body || opened?.contains(document.activeElement)) opener?.focus({ preventScroll: true })
    }
  }, [open, close, root, button, box])
}
