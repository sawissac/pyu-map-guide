import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { foldRow } from '../../lib/motion'
import type { Phase } from '../lib/useRemoval'

type RowProps = ComponentProps<'li'> & {
  /** Folds the row away while it is being deleted, and lets it in again when that is undone. */
  phase: Phase | null
  /** Moves along with the row before it, which the list then scrolls to instead. */
  follows?: boolean
}

/** A row of a list. The ones below it close the gap that it leaves. */
export function Row({ phase, follows = false, ...props }: RowProps) {
  const row = useRef<HTMLLIElement>(null)
  /** Deleted from its own page. The list then comes back first, so that it is seen to leave. */
  const [returned] = useState(phase === 'going')
  useLayoutEffect(() => {
    if (!phase || !row.current) return
    const fold = foldRow(row.current, phase === 'going' ? 'out' : 'in', returned && phase === 'going')
    return () => fold.cancel()
  }, [phase, returned])
  useEffect(() => {
    if (phase && !follows) row.current?.scrollIntoView({ block: 'nearest' })
  }, [phase, follows])
  return <li ref={row} inert={phase === 'going'} {...props} />
}
