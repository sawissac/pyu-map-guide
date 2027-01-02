import { IconArrowRight, IconArrowsExchange, IconEye, IconMapPin, IconX } from '@tabler/icons-react'
import { useEffect, useState, type FormEvent } from 'react'
import type { MapPoint } from '../../data/types'
import { deleteBuilding, saveBuilding, type BuildingDraft } from '../lib/api'
import type { Building } from '../lib/campus'
import { toggleKept, useKept } from '../lib/kept'
import { MOST_FLOORS } from '../lib/roomsCsv'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { USE_NAMES } from '../lib/uses'
import { useSaving } from '../lib/useSaving'
import './BuildingEditor.css'
import { Count } from './Count'
import { Area, Field } from './Field'
import { KeepButton } from './KeepButton'
import { PairSheet } from './PairSheet'
import { Panel, PanelPart } from './Panel'
import { Picker } from './Picker'
import { RemoveButton } from './RemoveButton'
import { RoomList } from './RoomList'
import { SaveButton } from './SaveButton'
import { SignPicker } from './SignPicker'
import { Tick } from './Tick'

const USES = Object.entries(USE_NAMES).map(([id, label]) => ({ id, label }))

type Draft = Omit<BuildingDraft, 'id' | 'at' | 'under_construction'> & { under_construction: boolean }

const draftOf = (b: Building | null): Draft => ({
  name: b?.name ?? '',
  codes: b?.codes.map(({ id, code }) => ({ id, code })) ?? [],
  detail: b?.detail ?? '',
  local_name: b?.local_name ?? '',
  about: b?.about ?? '',
  use: b?.use ?? 'hall',
  floors: b?.floors ?? null,
  is_active: b?.is_active ?? true,
  icon: b?.icon ?? null,
  under_construction: b?.under_construction ?? false,
})

type BuildingEditorProps = {
  tools: Tools
  /** Null for a new one. */
  building: Building | null
  /** The spot pressed for it on the map. */
  spot: MapPoint | null
  /** Lets a spot be chosen anew. Left out for a building whose shape is on the map. */
  onMove?: () => void
  /** Whether a press on the map chooses the spot now. */
  placing: boolean
  onBack: () => void
  /** Opens another building. */
  onOpen: (id: string) => void
  onSaved: (id: string) => void
}

export function BuildingEditor({ tools, building, spot, onMove, placing, onBack, onOpen, onSaved }: BuildingEditorProps) {
  const { campus, reload, onDirty, say, open, remove, seeCodes } = tools
  const [first, setFirst] = useState(() => draftOf(building))
  const [draft, setDraft] = useState(first)
  const [code, setCode] = useState('')
  const [codeProblem, setCodeProblem] = useState<string | null>(null)
  const [codeFault, setCodeFault] = useState(0)
  /** The building to swap with, and whether that was asked for. */
  const [otherId, setOtherId] = useState<string | null>(null)
  const [swapping, setSwapping] = useState(false)
  /** The code of another building that is about to move here. */
  const [movingId, setMovingId] = useState<string | null>(null)
  const { state, problem, fault, run, fail, clear } = useSaving()
  const kept = useKept()

  const changed = spot !== null || JSON.stringify(draft) !== JSON.stringify(first)
  const dirty = changed || code.trim() !== ''
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  const set = (change: Partial<Draft>) => {
    clear()
    setCodeProblem(null)
    setSwapping(false)
    setMovingId(null)
    setDraft((d) => ({ ...d, ...change }))
  }
  const refuseCode = (text: string) => {
    setCodeProblem(text)
    setCodeFault((n) => n + 1)
  }

  const typed = code.trim().toUpperCase()
  /** The other building that goes by the code that is typed. */
  const typedOwner = typed ? campus.buildings.find((b) => b.id !== building?.id && b.codes.some((c) => c.code === typed)) : undefined
  /** The code that is typed, when it has no building. */
  const typedFree = typed ? campus.codes.find((c) => c.code === typed && !c.building_id) : undefined
  /** Says under the field what adding the code will do. */
  const codeHint = () => {
    if (!typed) return building ? 'Type a new code to create it, or one that exists to move it here.' : 'Type a new code to create it. One that exists can move here once the building is saved.'
    if (typedFree) return `${typed} has no building now. Press Add, then save the building.`
    if (!typedOwner) return first.codes.some((c) => c.code === typed) ? `${typed} was taken off just now. Press Add, then save, to put it back.` : `${typed} is a new code. Press Add, then save the building.`
    if (!building) return `${typed} belongs to ${typedOwner.name}. It can move here once this building is saved.`
    return `${typed} belongs to ${typedOwner.name}. ${changed ? 'Save your other changes first. Then it can move here.' : 'Press Move to bring it here.'}`
  }

  /** The codes with the one that is typed, or null when it cannot be used. */
  const withTyped = (): Draft['codes'] | null => {
    if (!typed) return draft.codes
    if (typedFree) return [...draft.codes, { id: typedFree.id, code: typed }]
    const other = campus.codes.find((c) => c.code === typed && c.building_id !== building?.id)
    if (other) {
      refuseCode(`${typed} belongs to ${campus.buildings.find((b) => b.id === other.building_id)?.name ?? 'another building'}. ${building ? 'Press Move to bring it here.' : 'Use another one, or leave this empty and add it once the building is saved.'}`)
      return null
    }
    // One that was taken off and is put back keeps its rooms.
    return [...draft.codes, first.codes.find((c) => c.code === typed) ?? { code: typed }]
  }
  const addCode = () => {
    const theirs = campus.codes.find((c) => c.code === typed && c.building_id && c.building_id !== building?.id)
    if (building && theirs) return bringCode(theirs.id)
    const codes = withTyped()
    if (!codes) return
    set({ codes })
    setCode('')
  }
  /** Asks before a code of another building moves here. */
  const bringCode = (id: string) => {
    if (!building) return refuseCode('Add this building first. Then the code can move here.')
    if (changed) return refuseCode('Save your other changes first. Then the code can move here.')
    setCodeProblem(null)
    setMovingId(id)
  }
  const removeCode = ({ id, code: name }: Draft['codes'][number]) => {
    const rooms = campus.rooms.filter((r) => id && r.code_id === id).length
    if (rooms > 0) return refuseCode(`${some(rooms, 'room')} ${rooms === 1 ? 'uses' : 'use'} ${name}. Give ${rooms === 1 ? 'it' : 'them'} another code first.`)
    set({ codes: draft.codes.filter((c) => c.code !== name) })
  }

  const others = campus.buildings.filter((b) => b.id !== building?.id)
  const other = others.find((b) => b.id === otherId)
  /** The codes that can be added: only ones that exist, each with the building it comes from. */
  const takenOff = first.codes.filter((c) => !draft.codes.some((d) => d.code === c.code))
  const free = campus.codes.filter((c) => !c.building_id && !draft.codes.some((d) => d.id === c.id))
  const otherCodes = [
    ...takenOff.map((c) => ({ id: c.id ?? c.code, label: c.code, note: 'Taken off just now' })),
    ...free.map((c) => ({ id: c.id, label: c.code, note: 'No building' })),
    ...others.flatMap((b) => b.codes.map(({ id, code: label }) => ({ id, label, note: b.name, also: `${b.detail} ${b.local_name ?? ''}` }))),
  ]
  const pickCode = (id: string) => {
    const back = takenOff.find((c) => c.id === id)
    if (back) return set({ codes: [...draft.codes, back] })
    const unused = free.find((c) => c.id === id)
    if (unused) return set({ codes: [...draft.codes, { id: unused.id, code: unused.code }] })
    bringCode(id)
  }
  const moving = campus.codes.find((c) => c.id === movingId)
  const owner = others.find((b) => b.id === moving?.building_id)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (state !== 'idle') return
    if (!draft.name.trim()) return fail('Give the building a name.')
    // One that had no building may have been deleted since it was added here. It is then made anew.
    const codes = withTyped()?.map((c) => (c.id && !campus.codes.some((is) => is.id === c.id) ? { code: c.code } : c))
    if (!codes) return
    setCodeProblem(null)
    void run(async () => {
      const under_construction = draft.under_construction === first.under_construction ? undefined : draft.under_construction
      const id = await saveBuilding({ ...draft, under_construction, codes, id: building?.id ?? null, at: spot })
      const now = await reload()
      const saved = now.buildings.find((b) => b.id === id) ?? null
      const freed = now.codes.filter((c) => !c.building_id && first.codes.some((was) => was.id === c.id)).map((c) => c.code)
      const fresh = draftOf(saved)
      setFirst(fresh)
      setDraft(fresh)
      setCode('')
      onSaved(id)
      say(building ? `${fresh.name} is saved.${freed.length > 0 ? ` ${freed.join(' and ')} ${freed.length === 1 ? 'has' : 'have'} no building now.` : ''}` : saved?.at ? `${fresh.name} is on the map. You can add its rooms now.` : `${fresh.name} is saved. Give it a spot, or swap it with a building on the map.`)
    })
  }

  const sessions = campus.activities.flatMap((a) => a.sessions).filter((s) => s.building_id === building?.id)
  /** Rooms elsewhere that are named with a code of this one, which the database keeps from going. */
  const borrowed = campus.rooms.filter((r) => r.building_id !== building?.id && building?.codes.some((c) => c.id === r.code_id)).length
  const routes = campus.routes.filter((r) => campus.places.some((p) => p.building?.id === building?.id && (p.id === r.from_point_id || p.id === r.to_point_id))).length
  const questions = campus.questions.filter((q) => campus.places.some((p) => p.building?.id === building?.id && (p.id === q.from_point_id || p.id === q.to_point_id))).length

  return (
    <Panel
      title={building?.name ?? 'New building'}
      note={placing ? 'Press its spot on the map.' : building ? building.codes.map((c) => c.code).join(', ') || USE_NAMES[building.use] : 'Fill in the form. A spot on the map can come later.'}
      onBack={onBack}
      extra={building && <KeepButton key={building.id} kept={kept.includes(building.id)} onToggle={() => toggleKept(building.id)} />}
      testId="building-editor"
      foot={
        <>
          <p className="building-editor__state" role="status">
            {problem ? <span className="building-editor__problem">{problem}</span> : dirty ? 'Not saved yet' : 'Everything is saved'}
          </p>
          <SaveButton form="building-editor-form" state={state} words={[building ? 'Save building' : 'Add building', 'Saving', 'Saved']} festive={!building} disabled={!dirty} data-testid="building-editor-submit-button" />
        </>
      }
    >
      <form id="building-editor-form" className="building-editor" noValidate onSubmit={submit}>
        <Field
          label="Name"
          value={draft.name}
          onChange={(name) => set({ name })}
          problem={!draft.name.trim() ? problem : null}
          fault={fault}
          clearable
          data-testid="building-editor-name-input"
        />

        <div className="building-editor__codes">
          {draft.codes.length > 0 && (
            <ul className="building-editor__chips" aria-label="Codes" data-testid="building-editor-code-list">
              {draft.codes.map((c, i) => (
                <li key={c.code} className={i === 0 ? 'building-editor__chip building-editor__chip--main' : 'building-editor__chip'} data-testid={`building-editor-code-item-${c.code}`}>
                  <button
                    type="button"
                    className="building-editor__code"
                    disabled={i === 0}
                    aria-label={i === 0 ? `${c.code}, the main code` : `Make ${c.code} the main code`}
                    title={i === 0 ? 'The main code' : 'Make it the main code'}
                    data-testid={`building-editor-code-main-button-${c.code}`}
                    onClick={() => set({ codes: [c, ...draft.codes.filter((other) => other !== c)] })}
                  >
                    {c.code}
                    {i === 0 && draft.codes.length > 1 && <span className="building-editor__main">main</span>}
                  </button>
                  <button type="button" className="building-editor__off" aria-label={`Take ${c.code} off`} data-testid={`building-editor-code-remove-button-${c.code}`} onClick={() => removeCode(c)}>
                    <IconX className="building-editor__cross" stroke={2.25} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {draft.codes.length > 0 ? (
            <>
              <Picker label="Add another code" placeholder="Choose an existing code" search="Code or building" choices={otherCodes} value={null} onPick={pickCode} testId="building-editor-other-code" />
              <p key={codeFault} className={codeProblem ? 'building-editor__hint building-editor__hint--problem' : 'building-editor__hint'} role="status" data-testid="building-editor-code-message">
                {codeProblem ?? `Only a code that exists can be added. One that another building has moves here.${draft.codes.length > 1 ? ' Press a code to make it the main one.' : ''}`}
              </p>
            </>
          ) : (
            <Field
              label="Building code"
              placeholder={building ? 'New or existing, such as LB' : 'New code, such as LB'}
              hint={codeHint()}
              value={code}
              onChange={(value) => {
                setCode(value.toUpperCase())
                setCodeProblem(null)
                setMovingId(null)
              }}
              problem={codeProblem}
              fault={codeFault}
              maxLength={8}
              autoCapitalize="characters"
              autoComplete="off"
              data-testid="building-editor-code-input"
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || !code.trim()) return
                event.preventDefault()
                addCode()
              }}
              beside={
                <button type="button" className="building-editor__small" disabled={!code.trim()} data-testid="building-editor-code-add-button" onClick={addCode}>
                  {building && typedOwner ? 'Move' : 'Add'}
                </button>
              }
            />
          )}
          <button type="button" className="building-editor__link" data-testid="building-editor-all-codes-button" onClick={seeCodes}>
            See all codes
          </button>
          {building && moving && owner && (
            <PairSheet key={moving.id} tools={tools} building={building} other={owner} code={moving} onCancel={() => setMovingId(null)} onDone={onOpen} testId="building-editor-code-move" />
          )}
        </div>

        <SignPicker value={draft.icon} use={draft.use} code={draft.codes[0]?.code ?? code.trim()} onChange={(icon) => set({ icon })} testId="building-editor-sign" />

        <Field label="Building name on campus maps" value={draft.detail} onChange={(detail) => set({ detail })} data-testid="building-editor-detail-input" />
        <Field label="Thai name" lang="th" value={draft.local_name} onChange={(local_name) => set({ local_name })} data-testid="building-editor-local-name-input" />
        <Area label="About" value={draft.about} onChange={(about) => set({ about })} data-testid="building-editor-about-input" />
        <Picker label="Used for" choices={USES} value={draft.use} onPick={(use) => set({ use: use as Draft['use'] })} testId="building-editor-use" />

        <div className="building-editor__floors" role="group" aria-label="Floors">
          <span className="building-editor__label">Floors</span>
          <button type="button" className="building-editor__step" aria-label="One floor fewer" disabled={draft.floors === null} data-testid="building-editor-floors-less-button" onClick={() => set({ floors: draft.floors && draft.floors > 1 ? draft.floors - 1 : null })}>
            −
          </button>
          <output className="building-editor__number" data-testid="building-editor-floors-content">
            {draft.floors === null ? <span className="building-editor__unknown">Not known</span> : <Count value={draft.floors} />}
          </output>
          <button type="button" className="building-editor__step" aria-label="One floor more" disabled={draft.floors === MOST_FLOORS} data-testid="building-editor-floors-more-button" onClick={() => set({ floors: (draft.floors ?? 0) + 1 })}>
            +
          </button>
        </div>

        <Tick label="Show it to students" note="When off, it stays here and leaves their map." checked={draft.is_active} onChange={(is_active) => set({ is_active })} data-testid="building-editor-active-input" />
        <Tick
          label="Under construction"
          note={`${onMove ? 'The 3D map shows a building going up at its spot' : 'The 3D map puts scaffolding and a crane around it'}${draft.is_active ? '.' : ', without a name while it is hidden.'}`}
          checked={draft.under_construction}
          onChange={(under_construction) => set({ under_construction })}
          data-testid="building-editor-construction-input"
        />

        {onMove && (
          <div className="building-editor__pair">
            <button type="button" className="building-editor__link" aria-pressed={placing} data-testid="building-editor-move-button" onClick={onMove}>
              <IconMapPin className="building-editor__icon" stroke={1.9} aria-hidden="true" />
              {placing ? 'Press the map, or here to cancel' : spot || building?.at ? 'Choose another spot on the map' : 'Choose a spot on the map'}
            </button>
            {!spot && !building?.at && <p className="building-editor__hint">Not needed now. Without a spot, students do not see it until you swap it with a building on the map.</p>}
          </div>
        )}
      </form>

      {building ? (
        <>
          <RoomList key={building.id} tools={tools} building={building} />
          <PanelPart title="Activities here" note={<Count value={sessions.length} />}>
            <button type="button" className="building-editor__link" data-testid="building-editor-activity-button" onClick={() => open('activity', building.id)}>
              {sessions.length > 0 ? 'See and change them' : 'Add an activity here'}
              <IconArrowRight className="building-editor__icon building-editor__icon--leading" stroke={2} aria-hidden="true" />
            </button>
          </PanelPart>
          <PanelPart title="Swap places">
            <div className="building-editor__pair">
              <Picker
                label="With"
                placeholder="Choose a building"
                search="Name or code"
                choices={others.map((b) => ({ id: b.id, label: b.name, note: b.codes.map((c) => c.code).join(', ') || b.detail, also: `${b.detail} ${b.local_name ?? ''}` }))}
                value={otherId}
                onPick={(id) => {
                  setOtherId(id)
                  setSwapping(false)
                }}
                testId="building-editor-other"
              />
              {other && !swapping && (
                <button type="button" className="building-editor__link" disabled={dirty} data-testid="building-editor-swap-button" onClick={() => setSwapping(true)}>
                  <IconArrowsExchange className="building-editor__icon" stroke={1.9} aria-hidden="true" />
                  Swap places
                </button>
              )}
              {other && dirty && <p className="building-editor__hint">Save your changes first.</p>}
              {other && swapping && (
                <PairSheet key={other.id} tools={tools} building={building} other={other} onCancel={() => setSwapping(false)} onDone={onOpen} testId="building-editor-swap" />
              )}
            </div>
          </PanelPart>
          <RemoveButton
            label="Delete building"
            question={`Delete ${building.name}${[
              building.rooms.length && some(building.rooms.length, 'room'),
              sessions.length && some(sessions.length, 'activity time'),
              routes && some(routes, 'special route'),
              questions && some(questions, 'question'),
            ]
              .filter(Boolean)
              .map((part, i) => (i === 0 ? ` with its ${part}` : ` and ${part}`))
              .join('')}? To only hide it, turn off “Show it to students”.`}
            blocked={borrowed > 0 ? `${some(borrowed, 'room')} in other buildings ${borrowed === 1 ? 'uses' : 'use'} its code. Give ${borrowed === 1 ? 'it' : 'them'} another one first.` : null}
            testId="building-editor-remove"
            onRemove={() => {
              onDirty(false)
              onBack()
              remove({ ids: [building.id], name: building.name, commit: () => deleteBuilding(building.id) })
            }}
          />
        </>
      ) : (
        <p className="building-editor__later">
          <IconEye className="building-editor__icon" stroke={1.9} aria-hidden="true" />
          Rooms and activities can be added once it is saved.
        </p>
      )}
    </Panel>
  )
}
