import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { without, type Campus } from './campus'
import { drop, hold, isDeleting, settle } from './heldDelete'

/** What to delete: one thing, or several that go and come back together. */
export type Removal = {
  ids: string[]
  /** Starts a sentence, such as "Test choir" or "12 rooms". */
  name: string
  /** Deletes it from the database. */
  commit: () => Promise<void>
}

const are = (ids: string[]) => (ids.length === 1 ? 'is' : 'are')

/** A row on its way out, or on its way back in. */
export type Phase = 'going' | 'back'

/** How long a row may take to fold away, in ms. It first waits for the list it is in to come back. */
const FOLD_MS = 950
/** How long it counts as just back, in ms. */
const BACK_MS = 900

type Options = {
  campus: Campus
  reload: () => Promise<Campus>
  say: (text: string) => void
}

/**
 * Deletes things at once on the screen, and in the database a moment later, so that it can be undone. What goes is left
 * out of the campus everywhere: the lists, their counts and the map.
 */
export function useRemoval({ campus, reload, say }: Options) {
  const [phases, setPhases] = useState<ReadonlyMap<string, Phase | 'gone'>>(new Map())
  /** What the last delete was, for as long as it can be undone. */
  const [undoable, setUndoable] = useState<Pick<Removal, 'ids' | 'name'> | null>(null)
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const all = timers.current
    return () => all.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const set = useCallback((ids: string[], phase: Phase | 'gone' | null) => {
    setPhases((now) => {
      const next = new Map(now)
      for (const id of ids) {
        if (phase) next.set(id, phase)
        else next.delete(id)
      }
      return next
    })
  }, [])
  /** Moves on to the next phase after a while, unless something else has happened to it. */
  const later = useCallback((ids: string[], from: Phase, to: 'gone' | null, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      setPhases((now) => {
        const next = new Map(now)
        for (const id of ids) {
          if (now.get(id) !== from) continue
          if (to) next.set(id, to)
          else next.delete(id)
        }
        return next
      })
    }, ms)
    timers.current.add(timer)
  }, [])
  const bringBack = useCallback(
    (ids: string[]) => {
      set(ids, 'back')
      later(ids, 'back', null, BACK_MS)
    },
    [later, set],
  )

  const remove = ({ ids, name, commit }: Removal) => {
    set(ids, 'going')
    later(ids, 'going', 'gone', FOLD_MS)
    setUndoable({ ids, name })
    hold(async () => {
      setUndoable((now) => (now?.ids === ids ? null : now))
      try {
        await commit()
      } catch (error) {
        bringBack(ids)
        // Some may be gone all the same, or somebody else deleted them first.
        void reload().catch(() => {})
        return say(`${name} ${are(ids)} not deleted. ${error instanceof Error ? error.message : 'Something went wrong.'}`)
      }
      try {
        await reload()
        set(ids, null)
      } catch {
        // It is gone. It stays out of sight until the campus is read again.
      }
    })
  }
  const undo = () => {
    if (!undoable || !drop()) return
    setUndoable(null)
    bringBack(undoable.ids)
    say(`${undoable.name} ${are(undoable.ids)} back.`)
  }

  useEffect(() => {
    // Nobody comes back to undo it from another page, and this one may be closed there.
    const onHide = () => {
      if (document.visibilityState === 'hidden') void settle()
    }
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!isDeleting()) return
      void settle()
      event.preventDefault()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('beforeunload', onLeave)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('beforeunload', onLeave)
    }
  }, [])

  const left = useMemo(() => without(campus, new Set([...phases].filter(([, phase]) => phase === 'gone').map(([id]) => id))), [campus, phases])
  const phaseOf = (id: string): Phase | null => {
    const phase = phases.get(id)
    return phase && phase !== 'gone' ? phase : null
  }
  return { left, phaseOf, remove, undo, undoable }
}
