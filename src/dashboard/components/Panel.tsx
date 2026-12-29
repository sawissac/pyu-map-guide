import { IconArrowLeft, IconPlus } from '@tabler/icons-react'
import { useEffect, useRef, type ReactNode } from 'react'
import './Panel.css'
import { Reveal } from './Reveal'

type PanelProps = {
  title: string
  /** One line under the title. */
  note?: ReactNode
  onBack?: () => void
  /** Beside the title. */
  extra?: ReactNode
  /** Stays in sight at the bottom, however long the panel is. */
  foot?: ReactNode
  children: ReactNode
  testId: string
}

/** What a tab shows beside the map: a list, or what was opened from it. */
export function Panel({ title, note, onBack, extra, foot, children, testId }: PanelProps) {
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    body.current?.scrollTo(0, 0)
  }, [title])
  return (
    <div className={onBack ? 'panel panel--deeper' : 'panel'} data-testid={`${testId}-content`}>
      <header className="panel__top" data-grip>
        {onBack && (
          <button type="button" className="panel__back" aria-label="Back to the list" data-testid={`${testId}-back-button`} onClick={onBack}>
            <IconArrowLeft className="panel__icon" stroke={1.9} aria-hidden="true" />
          </button>
        )}
        <div className="panel__names">
          <h2 className="panel__title">
            <Reveal text={title} />
          </h2>
          {note && <p className="panel__note">{note}</p>}
        </div>
        {extra}
      </header>
      <div ref={body} className="panel__body">
        {children}
      </div>
      {foot && <footer className="panel__foot">{foot}</footer>}
    </div>
  )
}

/** A part of a panel under a small heading. */
export function PanelPart({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel__part">
      <h3 className="panel__heading">
        {title}
        {note !== undefined && <span className="panel__aside">{note}</span>}
      </h3>
      {children}
    </section>
  )
}

/** Adds something. Its cross turns as it is pressed, and `open` turns it into the way out. */
export function AddButton({ label, open = false, onPress, testId }: { label: string; open?: boolean; onPress: () => void; testId: string }) {
  return (
    <button type="button" className={open ? 'panel__add panel__add--open' : 'panel__add'} aria-expanded={open} data-testid={testId} onClick={onPress}>
      <IconPlus className="panel__plus" stroke={2.25} aria-hidden="true" />
      <span key={String(open)} className="panel__swap">
        {open ? 'Cancel' : label}
      </span>
    </button>
  )
}
