import { IconArrowLeft, IconPlus } from '@tabler/icons-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import './Panel.css'
import { Reveal } from './Reveal'

/** How far down each list was left, by its test id, to come back to it there. */
const left = new Map<string, number>()

type PanelProps = {
  title: string
  /** One line under the title. */
  note?: ReactNode
  onBack?: () => void
  /** What the way back is called, if it does not lead to a list. */
  backLabel?: string
  /** Puts the focus on the way back, for a panel that was opened from a button that is out of sight now. */
  backFocused?: boolean
  /** Beside the title. */
  extra?: ReactNode
  /** Stays in sight at the bottom, however long the panel is. */
  foot?: ReactNode
  children: ReactNode
  testId: string
}

/** What a tab shows beside the map: a list, or what was opened from it. */
export function Panel({ title, note, onBack, backLabel = 'Back to the list', backFocused, extra, foot, children, testId }: PanelProps) {
  const body = useRef<HTMLDivElement>(null)
  const isList = !onBack
  useLayoutEffect(() => {
    body.current?.scrollTo(0, isList ? (left.get(testId) ?? 0) : 0)
  }, [isList, testId, title])
  return (
    <div className={onBack ? 'panel panel--deeper' : 'panel'} data-testid={`${testId}-content`}>
      <header className="panel__top" data-grip>
        {onBack && (
          <button type="button" className="panel__back" aria-label={backLabel} autoFocus={backFocused} data-testid={`${testId}-back-button`} onClick={onBack}>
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
      <div ref={body} className="panel__body" onScroll={isList ? (event) => left.set(testId, event.currentTarget.scrollTop) : undefined}>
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
export function AddButton({ label, open = false, disabled = false, onPress, testId }: { label: string; open?: boolean; disabled?: boolean; onPress: () => void; testId: string }) {
  return (
    <button type="button" className={open ? 'panel__add panel__add--open' : 'panel__add'} aria-expanded={open} disabled={disabled} data-testid={testId} onClick={onPress}>
      <IconPlus className="panel__plus" stroke={2.25} aria-hidden="true" />
      <span key={String(open)} className="panel__swap">
        {open ? 'Cancel' : label}
      </span>
    </button>
  )
}
