import { IconArrowBackUp } from '@tabler/icons-react'
import { useEffect, useRef, type CSSProperties } from 'react'
import { pause, UNDO_MS } from '../lib/heldDelete'
import './UndoToast.css'

type UndoToastProps = {
  /** What was deleted. */
  name: string
  /** Whether that is more than one thing. */
  many: boolean
  onUndo: () => void
}

/** Says what was deleted, and takes it back. The ring runs out with the time left, and waits under the pointer. */
export function UndoToast({ name, many, onUndo }: UndoToastProps) {
  const latest = useRef(onUndo)
  useEffect(() => {
    latest.current = onUndo
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'z' || event.shiftKey || !(event.metaKey || event.ctrlKey)) return
      // In a field it takes back what was typed.
      if (event.target instanceof Element && event.target.closest('input, textarea')) return
      event.preventDefault()
      latest.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="undo-toast" role="status" data-testid="undo-toast-content" style={{ '--time': `${UNDO_MS}ms` } as CSSProperties} onPointerEnter={() => pause(true)} onPointerLeave={() => pause(false)}>
      <span className="undo-toast__text">{name} {many ? 'are' : 'is'} deleted.</span>
      <button type="button" className="undo-toast__button" data-testid="undo-toast-undo-button" onClick={onUndo}>
        <span className="undo-toast__clock" aria-hidden="true">
          <svg className="undo-toast__ring" viewBox="0 0 28 28">
            <circle className="undo-toast__left" cx={14} cy={14} r={12} pathLength={1} />
          </svg>
          <IconArrowBackUp className="undo-toast__icon" stroke={2.25} />
        </span>
        Undo
      </button>
    </div>
  )
}
