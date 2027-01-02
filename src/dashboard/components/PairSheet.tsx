import { useEffect, useRef } from 'react'
import { moveCode, swapBuildings } from '../lib/api'
import type { Building, Code } from '../lib/campus'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import './PairSheet.css'

type PairSheetProps = {
  tools: Tools
  /** The one that is open. */
  building: Building
  other: Building
  /** A code of the other one, to move to the open one. Without it the two buildings swap places. */
  code?: Code
  onCancel: () => void
  /** Called with the building to go on with. */
  onDone: (id: string) => void
  testId: string
}

/** PC, or the name of a building without a code. */
const short = (b: Building) => b.codes[0]?.code ?? b.name

/** Asks before two buildings are swapped, or before one gives a code to the other, and says what moves. */
export function PairSheet({ tools, building, other, code, onCancel, onDone, testId }: PairSheetProps) {
  const { reload, say } = tools
  const { state, problem, fault, run } = useSaving()
  const sheet = useRef<HTMLDivElement>(null)
  // It opens at the end of a long form.
  useEffect(() => {
    sheet.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  /** One of the two can be on no map. The other then goes off it. */
  const leaving = !building.at ? other : !other.at ? building : null
  /** Rooms of the other one that are named with the code. */
  const named = other.rooms.filter((r) => r.code_id === code?.id).length

  const go = () =>
    run(async () => {
      if (code) await moveCode(code.id, building)
      else await swapBuildings(building.id, other.id)
      await reload()
      say(code ? `${code.code} is a code of ${building.name} now.` : `${short(building)} and ${short(other)} have traded places.`)
      // After a swap, what was open stands at the other place.
      onDone(code ? building.id : other.id)
    })

  return (
    <div ref={sheet} key={fault} className={fault > 0 ? 'pair-sheet pair-sheet--shaking' : 'pair-sheet'} role="alertdialog" aria-label={code ? 'Move a code' : 'Swap buildings'} data-testid={`${testId}-content`}>
      {problem ? (
        <p className="pair-sheet__text pair-sheet__text--problem" role="alert" data-testid={`${testId}-error-message`}>
          {problem}
        </p>
      ) : code ? (
        <p className="pair-sheet__text">
          {code.code} moves from {other.name} to {building.name}. {other.name} stays on the map with its rooms and activities
          {other.codes.length === 1 && ', and shows an icon, as it has no other code'}.{named > 0 && ` ${some(named, 'room')} there ${named === 1 ? 'keeps' : 'keep'} ${code.code} in the name.`}
        </p>
      ) : (
        <p className="pair-sheet__text">
          {building.name} and {other.name} trade places on the map, with their names, icons, codes, rooms and activities. The shapes stay, and so do special routes and questions, which lead to a place. Swap again to put them back.
          {leaving && ` ${leaving.name} leaves the map, because the other has no spot on it yet.`}
        </p>
      )}
      <div className="pair-sheet__row">
        <button type="button" className="pair-sheet__choice" autoFocus data-testid={`${testId}-cancel-button`} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="pair-sheet__choice pair-sheet__choice--final" disabled={state !== 'idle'} data-testid={`${testId}-confirm-button`} onClick={() => void go()}>
          {state === 'busy' ? 'Working' : code ? `Move ${code.code} here` : 'Swap them'}
        </button>
      </div>
    </div>
  )
}
