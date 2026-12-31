import { IconArrowUpRight } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import { CREDITS } from '../data/credits'
import { character } from '../lib/character'
import { sinkAway } from '../lib/motion'
import './Credits.css'

type CreditsProps = {
  onClose: () => void
}

/** Who made what in the map, where it is used, and under which license. The character holds still while it is open. */
export function Credits({ onClose }: CreditsProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  const done = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
    // Or the dialog would start on its first link.
    done.current?.focus()
    character.paused = true
    return () => {
      character.paused = false
    }
  }, [])

  const close = async () => {
    if (closing.current) return
    closing.current = true
    await sinkAway(dialog.current)
    dialog.current?.close()
    // Or focus would go back to a button of the menu, and Space would press it instead of jumping.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="credits"
      aria-labelledby="credits-title"
      data-testid="credits-dialog"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // Closes this, and does not also leave.
        event.preventDefault()
        event.stopPropagation()
        void close()
      }}
    >
      <div className="credits__page">
        <h2 id="credits-title" className="credits__title">
          Credits
        </h2>
        <ul className="credits__list" data-testid="credits-list">
          {CREDITS.map(({ id, name, url, use, by, license, licenseUrl }) => (
            <li key={id} className="credits__item">
              <a className="credits__name" href={url} target="_blank" rel="noreferrer" data-testid={`credits-${id}-link`}>
                {name}
                <IconArrowUpRight className="credits__arrow" stroke={2} aria-hidden="true" />
              </a>
              <p className="credits__use">{use}</p>
              <p className="credits__by">
                {by},{' '}
                <a className="credits__license" href={licenseUrl} target="_blank" rel="noreferrer" data-testid={`credits-${id}-license-link`}>
                  {license}
                </a>
              </p>
            </li>
          ))}
        </ul>
        <button ref={done} type="button" className="credits__done" data-testid="credits-close-button" onClick={() => void close()}>
          Close
        </button>
      </div>
    </dialog>
  )
}
