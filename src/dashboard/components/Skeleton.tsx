import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import './Skeleton.css'

/** After this long, in ms, it is said that it takes longer than it should. */
const SLOW_MS = 7000
/** How wide the names of the rows are, in percent, so that they look like names. */
const NAMES = [62, 84, 70, 52, 78, 58, 74, 66]

/** Says that the campus is on its way, where the note of a panel will stand. */
export function LoadingNote() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <span key={String(slow)} className="skeleton__note" role="status" data-testid="dashboard-loading-message">
      {slow ? 'Still loading. The connection seems slow.' : 'Loading the campus'}
    </span>
  )
}

/** What a list is made of: buildings with a sign, routes without one, or activities as cards. */
type Kind = 'building' | 'route' | 'card'

function Rows({ kind, count }: { kind: Kind; count: number }) {
  return NAMES.slice(0, count).map((width, i) => (
    <span key={width} className={`skeleton__row skeleton__row--${kind}`} style={{ '--turn': i, '--width': `${width}%` } as CSSProperties}>
      {kind === 'building' && <span className="skeleton__bone skeleton__bone--sign" />}
      <span className="skeleton__lines">
        <span className="skeleton__bone skeleton__bone--name" />
        <span className="skeleton__bone skeleton__bone--detail" />
      </span>
      <span className="skeleton__bone skeleton__bone--switch" />
    </span>
  ))
}

type AwaitedProps = {
  /** Whether the rows are still on their way. */
  waiting: boolean
  kind: Kind
  /** How many rows stand in for them. */
  count?: number
  children: ReactNode
}

/** A list that is still loading: grey rows of the same size as its own, which fade as those come in on the same spot. */
export function Awaited({ waiting, kind, count = NAMES.length, children }: AwaitedProps) {
  const [gone, setGone] = useState(!waiting)
  return (
    <div className="skeleton">
      {!waiting && children}
      {!gone && (
        <div className={waiting ? 'skeleton__rows' : 'skeleton__rows skeleton__rows--leaving'} aria-hidden="true" onAnimationEnd={(event) => event.animationName === 'skeleton-leave' && setGone(true)}>
          <Rows kind={kind} count={count} />
        </div>
      )}
    </div>
  )
}
