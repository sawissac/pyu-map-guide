import { IconChevronRight } from '@tabler/icons-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { PARTY_LENGTHS, PARTY_THEMES, partyTheme, type PartyThemeId, type RoadSpot } from '../data/parties'
import type { MapPoint } from '../data/types'
import { cutLine, lengthOf, roadCalled, stretchOf } from '../lib/roadStretch'
import type { MapParty } from './components/CampusMap'
import { BuildingList } from './components/BuildingList'
import { Count } from './components/Count'
import { Panel, PanelPart } from './components/Panel'
import { PartyPreview } from './components/PartyPreview'
import { RemoveButton } from './components/RemoveButton'
import { Row } from './components/Row'
import { SaveButton } from './components/SaveButton'
import { Awaited, LoadingNote } from './components/Skeleton'
import { Switch } from './components/Switch'
import { Tick } from './components/Tick'
import { deleteParty, saveParty } from './lib/api'
import type { Building, Campus, Party } from './lib/campus'
import { partyIcon } from './lib/partyIcons'
import type { Tools, TabView } from './lib/tools'
import { useSaving } from './lib/useSaving'
import { useShowing } from './lib/useShowing'
import './useParties.css'

/** A party that is open. It has no theme until one is chosen. */
type Draft = { id: string | null; theme: PartyThemeId | null; building_id: string | null; spot: RoadSpot | null; is_active: boolean }

const DRAFT = 'draft'
const PLAIN = '#8a97a0'
const NEW_LENGTH = 240

const draftOf = (p: Party): Draft => ({ id: p.id, theme: partyTheme(p.theme)?.id ?? null, building_id: p.building_id, spot: p.spot, is_active: p.is_active })

/** Roads have no names, so one goes by the building nearest to the spot. */
function roadName(campus: Campus, { road, at }: RoadSpot) {
  const away = (b: Building) => (b.at ? Math.hypot(b.at[0] - at[0], b.at[1] - at[1]) : Infinity)
  const [nearest] = campus.buildings.filter((b) => b.at).sort((a, b) => away(a) - away(b))
  const kind = { path: 'Footpath', highway: 'Highway', main: 'Road', service: 'Lane' }[roadCalled(road)?.kind ?? 'main']
  return nearest ? `${kind} by ${nearest.name}` : kind
}

const middleOf = (line: MapPoint[]): MapPoint => cutLine(line, lengthOf(line) / 2, Infinity)[0] ?? line[0]

/** The Party tab: press a road or a building on the map, then choose the party it gets. */
export function useParties(tools: Tools): TabView {
  const { campus, loading, reload, guard, onDirty, say, show, remove, phaseOf } = tools
  const [draft, setDraft] = useState<Draft | null>(null)
  const [first, setFirst] = useState<Draft | null>(null)
  const [query, setQuery] = useState('')
  const { state, problem, fault, run, fail, clear } = useSaving()
  const showing = useShowing('parties', tools)

  // A place that was only pressed is nothing to lose.
  const dirty = draft !== null && draft.theme !== null && JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    // Off this tab nothing is open, so another tab's own word stands.
    if (!draft) return
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, draft, onDirty])

  const buildingOf = (id: string | null) => campus.buildings.find((b) => b.id === id) ?? null
  const building = buildingOf(draft?.building_id ?? null)
  const nameOf = (p: Pick<Draft, 'building_id' | 'spot'>) => (p.spot ? roadName(campus, p.spot) : (buildingOf(p.building_id)?.name ?? 'A place that is gone'))

  /** Not for what was pressed on the map itself, which is in view already. */
  const lookAt = ({ building_id, spot }: Pick<Draft, 'building_id' | 'spot'>) => {
    const at = buildingOf(building_id)?.at
    if (spot) show(stretchOf(spot))
    else if (at) show([at])
  }
  const open = (next: Draft) => {
    clear()
    setFirst(next)
    setDraft(next)
  }
  const discard = () => {
    clear()
    setDraft(null)
  }
  const set = (change: Partial<Draft>) => {
    clear()
    setDraft((d) => d && { ...d, ...change })
  }
  const openParty = (id: string, look = false) => {
    if (state !== 'idle' || id === (draft?.id ?? DRAFT)) return
    const party = campus.parties.find((p) => p.id === id)
    if (!party || showing.isBusy(party)) return
    guard(() => {
      open(draftOf(party))
      if (look) lookAt(party)
    })
  }
  /** A new party moves to wherever is pressed next, and keeps its theme. One that is saved stays where it is. */
  const start = (place: Pick<Draft, 'building_id' | 'spot'>) => {
    if (state !== 'idle') return
    if (draft && !draft.id) return set({ ...place, spot: place.spot && { ...place.spot, length: draft.spot ? draft.spot.length : place.spot.length } })
    guard(() => open({ id: null, theme: null, is_active: true, ...place }))
  }
  const pressBuilding = (b: Building) => {
    if (b.id === draft?.building_id) return
    const known = campus.parties.find((p) => p.building_id === b.id)
    if (known) return openParty(known.id)
    if (!b.at) return say(`${b.name} is not on the map yet. Give it a spot first.`)
    start({ building_id: b.id, spot: null })
  }

  const save = () => {
    if (!draft || state !== 'idle') return
    const { theme } = draft
    if (!theme) return fail('Choose a party first.')
    void run(async () => {
      const id = await saveParty({ ...draft, theme })
      const saved = (await reload()).parties.find((p) => p.id === id)
      if (saved) {
        setFirst(draftOf(saved))
        setDraft(draftOf(saved))
      }
      say(`${partyTheme(theme)?.label} is on at ${nameOf(draft)}.`)
    })
  }

  const signOf = (p: Draft, id: string, selected: boolean): MapParty => {
    const line = p.spot ? stretchOf(p.spot) : []
    const theme = partyTheme(p.theme)
    return {
      id,
      label: `${theme?.label ?? 'Party'}, ${nameOf(p)}`,
      icon: partyIcon(p.theme),
      color: theme?.colors[0] ?? PLAIN,
      road: p.spot && line.length > 1 ? { line, at: middleOf(line), width: roadCalled(p.spot.road)?.width ?? 12 } : null,
      building: p.theme ? buildingOf(p.building_id) : null,
      selected,
      on: p.is_active,
    }
  }
  const others = campus.parties.filter((p) => p.id !== draft?.id && phaseOf(p.id) !== 'going').map((p) => signOf({ ...draftOf(p), is_active: showing.isOn(p) }, p.id, false))
  const signs = draft ? [...others, signOf(draft, draft.id ?? DRAFT, true)] : others

  const added = useMemo(() => campus.buildings.flatMap((b) => (b.plot ? [{ id: b.slug, plot: b.plot }] : [])), [campus])
  const listed = campus.parties
  const theme = partyTheme(draft?.theme)
  const saved = partyTheme(first?.theme)

  const editor = draft && (draft.spot || building) && (
    <Panel
      title={nameOf(draft)}
      note={draft.id ? (saved ? `${saved.label} is on here.` : 'This party has a theme that is not known here.') : theme ? 'Press another place to move it there.' : 'Choose a party for this place.'}
      onBack={() => guard(discard)}
      testId="party-editor"
      foot={
        <>
          <p key={fault} className={problem ? 'use-parties__state use-parties__state--wrong' : 'use-parties__state'} role="status" data-testid="party-editor-state-message">
            {problem ?? (dirty ? 'Not saved yet' : draft.id ? 'Everything is saved' : 'No party chosen yet')}
          </p>
          <SaveButton type="button" state={state} words={[draft.id ? 'Save party' : 'Start party', 'Saving', 'Saved']} festive={!first?.id} disabled={!dirty} data-testid="party-editor-submit-button" onClick={save} />
        </>
      }
    >
      <PartyPreview
        label={theme ? `${theme.label} at ${nameOf(draft)}, in 3D` : `${nameOf(draft)}, in 3D`}
        spot={draft.spot ?? { building: building?.slug ?? '', at: building?.at ?? undefined, plot: building?.plot }}
        party={draft.theme}
        added={added}
      />
      <PanelPart title="Party">
        <div className="use-parties__themes" role="group" aria-label="Kind of party">
          {PARTY_THEMES.map(({ id, label, detail, colors }, i) => {
            const Icon = partyIcon(id)
            return (
              <button
                key={id}
                type="button"
                className={id === draft.theme ? 'use-parties__theme use-parties__theme--selected' : 'use-parties__theme'}
                style={{ '--party': colors[0], '--turn': i } as CSSProperties}
                aria-pressed={id === draft.theme}
                disabled={state === 'busy'}
                data-testid={`party-editor-theme-button-${id}`}
                onClick={() => set({ theme: id })}
              >
                <span className="use-parties__badge">
                  <Icon className="use-parties__icon" stroke={2} aria-hidden="true" />
                </span>
                <span className="use-parties__text">
                  <span className="use-parties__name">{label}</span>
                  <span className="use-parties__detail">{detail}</span>
                </span>
              </button>
            )
          })}
        </div>
      </PanelPart>
      {draft.spot && (
        <PanelPart title="How much of the road">
          <div className="use-parties__lengths" role="group" aria-label="How much of the road">
            {PARTY_LENGTHS.map(({ id, label, length }) => (
              <button
                key={id}
                type="button"
                className={draft.spot?.length === length ? 'use-parties__length use-parties__length--selected' : 'use-parties__length'}
                aria-pressed={draft.spot?.length === length}
                disabled={state === 'busy'}
                data-testid={`party-editor-length-button-${id}`}
                onClick={() => draft.spot && set({ spot: { ...draft.spot, length } })}
              >
                {label}
              </button>
            ))}
          </div>
        </PanelPart>
      )}
      <Tick label="Show it to students" note={draft.spot ? 'Cars turn round before it while it is on.' : undefined} checked={draft.is_active} onChange={(is_active) => set({ is_active })} data-testid="party-editor-active-input" />
      {building && !building.is_active && <p className="use-parties__empty">This building is hidden from students, so its party is too.</p>}
      {draft.id && (
        <RemoveButton
          label="End party"
          testId="party-editor-remove"
          onRemove={() => {
            const id = draft.id!
            const name = `The party at ${nameOf(draft)}`
            onDirty(false)
            discard()
            remove({ ids: [id], name, commit: () => deleteParty(id) })
          }}
        />
      )}
    </Panel>
  )

  return {
    map: {
      selectedIds: building ? [building.id] : [],
      onPressBuilding: pressBuilding,
      onPressRoad: loading ? undefined : (road, at) => start({ building_id: null, spot: { road: road.id, at, length: NEW_LENGTH } }),
      parties: signs,
      onPressParty: (id) => openParty(id),
    },
    discard,
    select: (id) => {
      const goal = buildingOf(id)
      if (!goal) return
      pressBuilding(goal)
      if (goal.at) show([goal.at])
    },
    panel: editor || (
      <Panel title="Party" note={loading ? <LoadingNote /> : 'Press any road or building on the map to start a party there.'} testId="party-panel">
        {(loading || listed.length > 0) && (
          <PanelPart title="On now" note={loading ? undefined : <Count value={listed.length} />}>
            <Awaited waiting={loading} kind="card" count={2}>
              <ul className="use-parties__rows" data-testid="party-panel-list">
                {listed.map((party, i) => {
                  const Icon = partyIcon(party.theme)
                  const known = partyTheme(party.theme)
                  const name = nameOf(party)
                  return (
                    <Row key={party.id} phase={phaseOf(party.id)} className="use-parties__card" style={{ '--turn': Math.min(i, 10), '--party': known?.colors[0] ?? PLAIN } as CSSProperties}>
                      <button type="button" disabled={showing.isBusy(party)} className={showing.isOn(party) ? 'use-parties__open' : 'use-parties__open use-parties__open--off'} data-testid={`party-panel-item-${party.id}`} onClick={() => openParty(party.id, true)}>
                        <span className="use-parties__badge">
                          <Icon className="use-parties__icon" stroke={2} aria-hidden="true" />
                        </span>
                        <span className="use-parties__text">
                          <span className="use-parties__name">{name}</span>
                          <span className="use-parties__detail">{showing.isOn(party) ? (known?.label ?? 'Unknown theme') : 'Hidden from students'}</span>
                        </span>
                        <IconChevronRight className="use-parties__arrow" stroke={2} aria-hidden="true" />
                      </button>
                      <Switch label={`Show the party at ${name} to students`} on={showing.isOn(party)} busy={showing.isBusy(party)} onChange={(on) => void showing.turn(party, on, `the party at ${name}`)} data-testid={`party-panel-shown-switch-${party.id}`} />
                    </Row>
                  )
                })}
              </ul>
            </Awaited>
          </PanelPart>
        )}
        <PanelPart title="Buildings">
          <BuildingList
            tools={tools}
            buildings={campus.buildings}
            query={query}
            onQuery={setQuery}
            onPick={(b) => {
              pressBuilding(b)
              if (b.at) show([b.at])
            }}
            noteOf={(b) => partyTheme(campus.parties.find((p) => p.building_id === b.id)?.theme)?.label ?? 'No party'}
          />
        </PanelPart>
      </Panel>
    ),
  }
}
