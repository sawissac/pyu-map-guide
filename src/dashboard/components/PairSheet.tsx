import { useEffect, useRef } from 'react'
import { combineBuildings, swapBuildings } from '../lib/api'
import type { Building } from '../lib/campus'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import './PairSheet.css'

type PairSheetProps = {
  tools: Tools
  /** `join` is a combine that can only go into the open building. */
  kind: 'swap' | 'combine' | 'join'
  /** The one that is open. */
  building: Building
  other: Building
  onCancel: () => void
  /** Called with the building to go on with. */
  onDone: (id: string) => void
  testId: string
}

/** PC, or the name of a building without a code. */
const short = (b: Building) => b.codes[0]?.code ?? b.name
const LISTED = new Intl.ListFormat('en')

/** Asks before two buildings are swapped or combined, and says what moves. */
export function PairSheet({ tools, kind, building, other, onCancel, onDone, testId }: PairSheetProps) {
  const { campus, reload, say } = tools
  const { state, problem, fault, run } = useSaving()
  const sheet = useRef<HTMLDivElement>(null)
  // It opens at the end of a long form.
  useEffect(() => {
    sheet.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  /** What a building brings along. */
  const load = (b: Building) => {
    const times = campus.activities.flatMap((a) => a.sessions).filter((s) => s.building_id === b.id).length
    const parts = [
      b.codes.length > 0 && `the ${b.codes.length === 1 ? 'code' : 'codes'} ${LISTED.format(b.codes.map((c) => c.code))}`,
      b.rooms.length > 0 && some(b.rooms.length, 'room'),
      times > 0 && some(times, 'activity time'),
    ].filter((part) => typeof part === 'string')
    return parts.length > 0 ? LISTED.format(parts) : 'no codes, rooms or activities'
  }

  /** One of the two can be on no map. The other then goes off it. */
  const leaving = !building.at ? other : !other.at ? building : null

  const swap = () =>
    run(async () => {
      await swapBuildings(building.id, other.id)
      await reload()
      say(`${short(building)} and ${short(other)} have traded places.`)
      // What was open now stands at the other place.
      onDone(other.id)
    })
  const combine = (into: Building, from: Building) =>
    run(async () => {
      await combineBuildings(into.id, from.id)
      await reload()
      say(`${short(from)} is part of ${into.name} now.`)
      onDone(into.id)
    })

  const actions =
    kind === 'swap'
      ? [{ id: 'confirm', label: 'Swap them', go: swap }]
      : kind === 'join'
        ? [{ id: 'confirm', label: `Add ${short(other)}`, go: () => combine(building, other) }]
        : [
            { id: 'keep-this', label: `Keep ${short(building)}`, go: () => combine(building, other) },
            { id: 'keep-other', label: `Keep ${short(other)}`, go: () => combine(other, building) },
          ]

  return (
    <div ref={sheet} key={fault} className={fault > 0 ? 'pair-sheet pair-sheet--shaking' : 'pair-sheet'} role="alertdialog" aria-label={kind === 'swap' ? 'Swap buildings' : 'Combine buildings'} data-testid={`${testId}-content`}>
      {problem ? (
        <p className="pair-sheet__text pair-sheet__text--problem" role="alert" data-testid={`${testId}-error-message`}>
          {problem}
        </p>
      ) : kind === 'swap' ? (
        <p className="pair-sheet__text">
          {building.name} and {other.name} trade places on the map, with their names, codes, rooms and activities. The shapes stay, and so do special routes, which lead to a place. Swap again to put them back.
          {leaving && ` ${leaving.name} leaves the map, because the other has no spot on it yet.`}
        </p>
      ) : kind === 'join' ? (
        <p className="pair-sheet__text">
          {other.name} becomes part of {building.name}, with {load(other)}. Its own label leaves the students’ map. There is no button to split them again.
        </p>
      ) : (
        <>
          <p className="pair-sheet__text">Which one stays? It keeps its name and place and gets what the other has. The other’s label leaves the students’ map. There is no button to split them again.</p>
          <ul className="pair-sheet__loads">
            {[building, other].map((b) => (
              <li key={b.id} className="pair-sheet__load">
                {b.name}: {load(b)}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="pair-sheet__row">
        <button type="button" className="pair-sheet__choice" autoFocus data-testid={`${testId}-cancel-button`} onClick={onCancel}>
          Cancel
        </button>
        {actions.map(({ id, label, go }) => (
          <button key={id} type="button" className="pair-sheet__choice pair-sheet__choice--final" disabled={state !== 'idle'} data-testid={`${testId}-${id}-button`} onClick={() => void go()}>
            {state === 'busy' ? 'Working' : label}
          </button>
        ))}
      </div>
    </div>
  )
}
