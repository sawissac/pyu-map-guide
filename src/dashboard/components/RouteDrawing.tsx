import { IconArrowDown, IconArrowsUpDown, IconArrowUp, IconX } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { Place } from '../lib/campus'
import { choicesOf } from '../lib/drawing'
import { Count } from './Count'
import { PanelPart } from './Panel'
import { Picker } from './Picker'
import './RouteDrawing.css'

type RouteDrawingProps = {
  /** All it can start and end at. */
  places: Place[]
  from: Place | null
  to: Place | null
  stops: Place[]
  /** Said for as long as it has no points on the way. */
  empty: string
  /** Between the two ends and the points on the way, once both ends are there. */
  children?: ReactNode
  /** An end was chosen by its name. */
  onEnd: (end: 'from' | 'to', id: string) => void
  onClear: (end: 'from' | 'to') => void
  onSwap: () => void
  /** Moves the stop at `i` up or down the list. */
  onMove: (i: number, by: number) => void
  onRemove: (stop: Place) => void
  testId: string
}

/** A route that is being drawn on the map: its two ends, and the points to walk past. */
export function RouteDrawing({ places, from, to, stops, empty, children, onEnd, onClear, onSwap, onMove, onRemove, testId }: RouteDrawingProps) {
  const choices = choicesOf(places)
  return (
    <>
      <ol className="route-drawing__ends">
        {([['A', from, 'Start', 'from'], ['B', to, 'End', 'to']] as const).map(([letter, place, name, end]) => (
          <li key={letter} className={place ? 'route-drawing__end route-drawing__end--set' : 'route-drawing__end'}>
            <span className="route-drawing__letter">{letter}</span>
            <div className="route-drawing__choice">
              <Picker
                label={name}
                choices={choices.filter(({ id }) => id !== (end === 'from' ? to : from)?.id)}
                value={place?.id ?? null}
                placeholder="Press the map, or choose"
                search="Name, code or point"
                onPick={(id) => onEnd(end, id)}
                testId={`${testId}-${name.toLowerCase()}`}
              />
            </div>
            {place && (
              <button type="button" className="route-drawing__button" aria-label={`Choose another ${name.toLowerCase()} on the map`} data-testid={`${testId}-${name.toLowerCase()}-clear-button`} onClick={() => onClear(end)}>
                <IconX className="route-drawing__icon" stroke={2} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ol>
      {from && to && (
        <>
          <button type="button" className="route-drawing__swap" data-testid={`${testId}-swap-button`} onClick={onSwap}>
            <IconArrowsUpDown className="route-drawing__icon" stroke={2} aria-hidden="true" />
            Swap start and end
          </button>
          {children}
          <PanelPart title="Points on the way" note={<Count value={stops.length} />}>
            {stops.length === 0 ? (
              <p className="route-drawing__empty">{empty}</p>
            ) : (
              <ol className="route-drawing__stops" data-testid={`${testId}-stop-list`}>
                {stops.map((stop, i) => (
                  <li key={stop.id} className="route-drawing__stop" data-testid={`${testId}-stop-item-${stop.label}`}>
                    <span className="route-drawing__letter route-drawing__letter--stop">{i + 1}</span>
                    <span className="route-drawing__place">{stop.label}</span>
                    <button type="button" className="route-drawing__button" aria-label={`Pass ${stop.label} earlier`} disabled={i === 0} data-testid={`${testId}-stop-earlier-button-${stop.label}`} onClick={() => onMove(i, -1)}>
                      <IconArrowUp className="route-drawing__icon" stroke={2} aria-hidden="true" />
                    </button>
                    <button type="button" className="route-drawing__button" aria-label={`Pass ${stop.label} later`} disabled={i === stops.length - 1} data-testid={`${testId}-stop-later-button-${stop.label}`} onClick={() => onMove(i, 1)}>
                      <IconArrowDown className="route-drawing__icon" stroke={2} aria-hidden="true" />
                    </button>
                    <button type="button" className="route-drawing__button" aria-label={`Take ${stop.label} off`} data-testid={`${testId}-stop-remove-button-${stop.label}`} onClick={() => onRemove(stop)}>
                      <IconX className="route-drawing__icon" stroke={2} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </PanelPart>
        </>
      )}
    </>
  )
}
