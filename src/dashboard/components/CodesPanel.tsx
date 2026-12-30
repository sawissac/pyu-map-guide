import { IconChevronRight } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { deleteCode } from '../lib/api'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { CodeStack } from './CodeStack'
import './CodesPanel.css'
import { Field } from './Field'
import { Panel, PanelPart } from './Panel'
import { RemoveButton } from './RemoveButton'
import { Row } from './Row'

type CodesPanelProps = {
  tools: Tools
  /** Opens the building that goes by the pressed code. */
  onPick: (buildingId: string) => void
  onBack: () => void
}

const inOrder = new Intl.Collator('en', { numeric: true }).compare

/** Every code there is, from A to Z, with the building that goes by it. Those without a building come first, and can be deleted. */
export function CodesPanel({ tools, onPick, onBack }: CodesPanelProps) {
  const { campus, phaseOf, remove } = tools
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase()
  const codes = campus.buildings
    .flatMap((building) =>
      building.codes.map(({ id, code }, i) => {
        const rooms = campus.rooms.filter((r) => r.code_id === id).length
        const note = [building.codes.length > 1 && (i === 0 ? 'Main code' : 'Other code'), rooms > 0 ? some(rooms, 'room') : 'No rooms', !building.is_active && 'Hidden from students'].filter(Boolean).join(' · ')
        return { id, code, building, note }
      }),
    )
    .sort((a, b) => inOrder(a.code, b.code))
  /** Codes that start with what is typed come before buildings that only have it somewhere in their name. */
  const starts = (code: string) => Number(code.toLowerCase().startsWith(words))
  const free = campus.codes.filter((c) => !c.building_id).sort((a, b) => inOrder(a.code, b.code))
  const foundFree = free.filter(({ code }) => code.toLowerCase().includes(words))
  const all = codes.length + free.length
  const found = codes
    .filter(({ code, building }) => [code, building.name, building.detail, building.local_name ?? ''].some((text) => text.toLowerCase().includes(words)))
    .sort((a, b) => starts(b.code) - starts(a.code))

  return (
    <Panel
      title="Building codes"
      note={codes.length > 0 ? `${some(codes.length, 'code')} in use. Press one to open its building.` : 'No building goes by a code yet.'}
      onBack={onBack}
      backLabel="Back"
      backFocused
      testId="codes-panel"
    >
      {all > 0 && (
        <Field
          label="Find a code"
          value={query}
          onChange={setQuery}
          clearable
          placeholder="Code or building"
          inputMode="search"
          autoComplete="off"
          data-testid="codes-panel-search-input"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && words && found.length > 0) onPick(found[0].building.id)
          }}
        />
      )}
      {all > 0 && found.length + foundFree.length === 0 && (
        <p className="codes-panel__empty" data-testid="codes-panel-empty-message">
          No code matches “{query.trim()}”.
        </p>
      )}
      {foundFree.length > 0 && (
        <PanelPart title="Without a building" note={foundFree.length}>
          <ul className="codes-panel" data-testid="codes-panel-free-list">
            {foundFree.map(({ id, code }, i) => {
              const rooms = campus.rooms.filter((r) => r.code_id === id).length
              return (
                <Row key={id} phase={phaseOf(id)} className="codes-panel__row" style={{ '--turn': Math.min(i, 12) } as CSSProperties} data-testid={`codes-panel-free-item-${code}`}>
                  <div className="codes-panel__line">
                    <span className="codes-panel__code">
                      <CodeStack codes={[code]} />
                    </span>
                    <span className="codes-panel__text">
                      <span className="codes-panel__name">{code}</span>
                      <span className="codes-panel__note">{rooms > 0 ? `In the name of ${some(rooms, 'room')}` : 'Not in use'}</span>
                    </span>
                    <RemoveButton
                      small
                      label={`Delete ${code}`}
                      blocked={rooms > 0 ? `${some(rooms, 'room')} ${rooms === 1 ? 'uses' : 'use'} ${code}. Give ${rooms === 1 ? 'it' : 'them'} another code first.` : null}
                      testId={`codes-panel-remove-${code}`}
                      onRemove={() => remove({ ids: [id], name: code, commit: () => deleteCode(id) })}
                    />
                  </div>
                </Row>
              )
            })}
          </ul>
        </PanelPart>
      )}
      {found.length > 0 && foundFree.length > 0 && <h3 className="codes-panel__heading">In use</h3>}
      {found.length > 0 && (
        <ul className="codes-panel" data-testid="codes-panel-list">
          {found.map(({ id, code, building, note }, i) => (
            <li key={id} className="codes-panel__row" style={{ '--turn': Math.min(i, 12) } as CSSProperties}>
              <button type="button" className="codes-panel__button" data-testid={`codes-panel-item-${code}`} onClick={() => onPick(building.id)}>
                <span className="codes-panel__code">
                  <CodeStack codes={[code]} />
                </span>
                <span className="codes-panel__text">
                  <span className="codes-panel__name">{building.name}</span>
                  <span className="codes-panel__note">{note}</span>
                </span>
                <IconChevronRight className="codes-panel__arrow" stroke={2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {codes.length > 0 && !words && <p className="codes-panel__hint">To delete a code, take it off its building first. It is then listed here without a building.</p>}
    </Panel>
  )
}
