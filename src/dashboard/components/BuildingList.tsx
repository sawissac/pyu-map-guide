import { IconChevronRight, IconHeartFilled } from '@tabler/icons-react'
import type { CSSProperties } from 'react'
import { SignIcon } from '../../components/SignIcon'
import { lettersFor } from '../../lib/landmarkIcons'
import type { Building } from '../lib/campus'
import { useKept } from '../lib/kept'
import type { Tools } from '../lib/tools'
import type { Showing } from '../lib/useShowing'
import './BuildingList.css'
import { CodeStack } from './CodeStack'
import { Field } from './Field'
import { Row } from './Row'
import { Awaited } from './Skeleton'
import { Switch } from './Switch'

type BuildingListProps = {
  tools: Tools
  buildings: Building[]
  /** What is typed in its search. Kept by the tab, so that it is still there after a building was opened. */
  query: string
  onQuery: (query: string) => void
  onPick: (building: Building) => void
  /** What to say of a building besides its name. */
  noteOf: (building: Building) => string
  /** Gives each a switch that shows it to students or hides it. */
  showing?: Showing
}

/** Every building, to find one by its name or code. The other way to the map's. */
export function BuildingList({ tools, buildings, query, onQuery, onPick, noteOf, showing }: BuildingListProps) {
  const kept = useKept()
  const words = query.trim().toLowerCase()
  const found = buildings
    .filter((b) => [b.name, b.detail, b.local_name ?? '', ...b.codes.map((c) => c.code)].some((text) => text.toLowerCase().includes(words)))
    .sort((a, b) => Number(kept.includes(b.id)) - Number(kept.includes(a.id)))
  return (
    <div className="building-list">
      <Field label="Find a building" value={query} onChange={onQuery} clearable placeholder="Name or code" type="text" inputMode="search" data-testid="building-list-search-input" />
      <Awaited waiting={tools.loading} kind="building">
        {found.length === 0 ? (
          <p className="building-list__empty" data-testid="building-list-empty-message">
            No building matches “{query.trim()}”.
          </p>
        ) : (
          <ul className="building-list__rows" data-testid="building-list-list">
            {found.map((building, i) => {
              const codes = building.codes.map((c) => c.code)
              const letters = lettersFor({ icon: building.icon, codes })
              const on = showing ? showing.isOn(building) : building.is_active
              return (
                <Row key={building.id} phase={tools.phaseOf(building.id)} className="building-list__row" style={{ '--turn': Math.min(i, 12) } as CSSProperties}>
                  <button type="button" disabled={showing?.isBusy(building)} className={on ? 'building-list__button' : 'building-list__button building-list__button--off'} data-testid={`building-list-item-${building.slug}`} onClick={() => onPick(building)}>
                    <span className="building-list__sign">{letters.length > 0 ? <CodeStack codes={letters} /> : <SignIcon of={building} className="building-list__icon" stroke={1.75} />}</span>
                    <span className="building-list__text">
                      <span className="building-list__name">{building.name}</span>
                      <span className="building-list__note">{[...(letters.length > 0 ? [] : codes), on ? noteOf(building) : 'Hidden from students'].join(' · ')}</span>
                    </span>
                    {kept.includes(building.id) && <IconHeartFilled className="building-list__heart" aria-label="Kept at the top" />}
                    <IconChevronRight className="building-list__arrow" stroke={2} aria-hidden="true" />
                  </button>
                  {showing && (
                    <Switch
                      label={`Show ${building.name} to students`}
                      on={on}
                      busy={showing.isBusy(building)}
                      onChange={(next) => void showing.turn(building, next, building.name)}
                      data-testid={`building-list-shown-switch-${building.slug}`}
                    />
                  )}
                </Row>
              )
            })}
          </ul>
        )}
      </Awaited>
    </div>
  )
}
