import { useCallback, useEffect, useRef, useState } from 'react'
import { settle } from './heldDelete'

export type SaveState = 'idle' | 'busy' | 'done'

/** Follows one thing being saved, for a button that shows it. `fault` counts failures, so that each one can shake the form. */
export function useSaving() {
  const [state, setState] = useState<SaveState>('idle')
  const [problem, setProblem] = useState<string | null>(null)
  const [fault, setFault] = useState(0)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const fail = useCallback((text: string) => {
    setProblem(text)
    setFault((n) => n + 1)
  }, [])

  const run = useCallback(
    async (work: () => Promise<void>) => {
      window.clearTimeout(timer.current)
      setProblem(null)
      setState('busy')
      try {
        await settle()
        await work()
        setState('done')
        timer.current = window.setTimeout(() => setState('idle'), 1800)
        return true
      } catch (error) {
        setState('idle')
        fail(error instanceof Error ? error.message : 'Something went wrong. Try again.')
        return false
      }
    },
    [fail],
  )
  const clear = useCallback(() => setProblem(null), [])
  return { state, problem, fault, run, fail, clear }
}
