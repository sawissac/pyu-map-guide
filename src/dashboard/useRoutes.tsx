import { IconArrowDown, IconArrowUp, IconArrowsExchange, IconX } from '@tabler/icons-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { findRoute, type Route } from '../lib/routes'
import { Count } from './components/Count'
import { Field } from './components/Field'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { RemoveButton } from './components/RemoveButton'
import { Row } from './components/Row'
import { SaveButton } from './components/SaveButton'
import { Awaited, LoadingNote } from './components/Skeleton'
import { Switch } from './components/Switch'
import { Tick } from './components/Tick'
import { deleteRoute, saveRoute, type RouteDraft } from './lib/api'
import type { Campus, CustomRoute, Place } from './lib/campus'
import type { Tools, TabView } from './lib/tools'
import { useSaving } from './lib/useSaving'
import { useShowing } from './lib/useShowing'
import './useRoutes.css'

const EMPTY: RouteDraft = { id: null, from: null, to: null, stops: [], both_ways: true, note: '', is_active: true }

const draftOf = (r: CustomRoute): RouteDraft => ({ id: r.id, from: r.from_point_id, to: r.to_point_id, stops: r.stops, both_ways: r.both_ways, note: r.note ?? '', is_active: r.is_active })

const placeIn = (campus: Campus, id: string | null) => campus.places.find((p) => p.id === id) ?? null

/** The walk between two places, past the stops. A building that the paths do not know of is reached from where it stands. */
function walk(from: Place | null, to: Place | null, stops: Place[] = []): Route | null {
  if (!from || !to) return null
  const via = stops.map((s) => s.key)
  const places = [from, to].filter(({ building }) => building).map(({ key, building, at }) => [key, building?.plot?.door ?? at] as const)
  return findRoute(from.key, to.key, via, Object.fromEntries(places))
}

/** The Routes tab: press the start and the end on the map, then the points to walk past. */
export function useRoutes(tools: Tools): TabView {
  const { campus, loading, reload, guard, onDirty, say, show, remove, phaseOf } = tools
  const [draft, setDraft] = useState<RouteDraft | null>(null)
  const [first, setFirst] = useState<RouteDraft>(EMPTY)
  const { state, problem, fault, run, fail, clear } = useSaving()
  const showing = useShowing('custom_routes', tools)

  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    // Off this tab nothing is open, so another tab's own word stands.
    if (!draft) return
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, draft, onDirty])

  const from = placeIn(campus, draft?.from ?? null)
  const to = placeIn(campus, draft?.to ?? null)
  const stops = draft?.stops.flatMap((id) => placeIn(campus, id) ?? []) ?? []
  const usual = walk(from, to)
  const special = stops.length > 0 ? walk(from, to, stops) : null

  const open = (next: RouteDraft) => {
    clear()
    setFirst(next)
    setDraft(next)
    const a = placeIn(campus, next.from)
    const b = placeIn(campus, next.to)
    const line = walk(a, b, next.stops.flatMap((id) => placeIn(campus, id) ?? []))
    if (line) show(line.line)
  }
  const discard = () => {
    clear()
    setDraft(null)
  }
  const set = (change: Partial<RouteDraft>) => {
    clear()
    setDraft((d) => d && { ...d, ...change })
  }

  const press = (place: Place) => {
    if (state !== 'idle') return
    const now = draft ?? EMPTY
    if (!draft) setFirst(EMPTY)
    clear()
    if (!now.from) return setDraft({ ...now, from: place.id })
    if (!now.to) {
      if (place.id === now.from) return setDraft({ ...now, from: null })
      const known = campus.routes.find(
        (r) => (r.from_point_id === now.from && r.to_point_id === place.id) || (r.both_ways && r.from_point_id === place.id && r.to_point_id === now.from),
      )
      if (known) {
        say('This route is there already, so here it is.')
        return open(draftOf(known))
      }
      const line = walk(placeIn(campus, now.from), place)
      if (line) show(line.line)
      return setDraft({ ...now, to: place.id })
    }
    if (place.building) return say('A route goes past points of the paths, not buildings.')
    if (place.id === now.from || place.id === now.to) return
    setDraft({ ...now, stops: now.stops.includes(place.id) ? now.stops.filter((id) => id !== place.id) : [...now.stops, place.id] })
  }

  const save = () => {
    if (!draft || state !== 'idle') return
    if (!from || !to) return fail('Press where it starts and ends on the map.')
    if (stops.length === 0) return fail('Press at least one point to walk past. Without one, students get the usual route.')
    if (!special) return fail('The paths do not connect these points.')
    void run(async () => {
      const id = await saveRoute(draft)
      const saved = (await reload()).routes.find((r) => r.id === id)
      if (saved) {
        setFirst(draftOf(saved))
        setDraft(draftOf(saved))
      }
      say(`${from.label} to ${to.label} is saved.`)
    })
  }
  const move = (i: number, by: number) => {
    if (!draft) return
    const next = [...draft.stops]
    next.splice(i + by, 0, ...next.splice(i, 1))
    set({ stops: next })
  }

  const steps = new Map(stops.map((s, i) => [s.id, String(i + 1)]))
  if (from) steps.set(from.id, 'A')
  if (to) steps.set(to.id, 'B')
  const title = from && to ? `${from.label} to ${to.label}` : 'New route'
  const extra = usual && special ? special.metres - usual.metres : 0

  return {
    map: {
      selectedIds: [from, to].flatMap((p) => p?.building?.id ?? []),
      onPressBuilding: (building) => {
        const place = campus.places.find((p) => p.building?.id === building.id)
        if (place) press(place)
      },
      junctions: campus.places.filter((p) => !p.building),
      onPressJunction: press,
      steps,
      lines: [...(usual ? [{ id: 'usual', points: usual.line, kind: 'plain' as const }] : []), ...(special ? [{ id: 'special', points: special.line, kind: 'custom' as const }] : [])],
    },
    discard,
    select: () => {},
    needsMap: draft !== null && !(from && to),
    panel: draft ? (
      <Panel
        title={title}
        note={!from ? 'Press where it starts: a building or a point.' : !to ? 'Now press where it ends.' : 'Press the points to walk past, in order.'}
        onBack={() => guard(discard)}
        testId="route-editor"
        foot={
          <>
            <p key={fault} className={problem ? 'use-routes__state use-routes__state--wrong' : 'use-routes__state'} role="status">
              {problem ?? (dirty ? 'Not saved yet' : 'Everything is saved')}
            </p>
            <SaveButton type="button" state={state} words={['Save route', 'Saving', 'Saved']} festive={!first.id} disabled={!dirty} data-testid="route-editor-submit-button" onClick={save} />
          </>
        }
      >
        <ol className="use-routes__ends">
          {([['A', from, 'Start'], ['B', to, 'End']] as const).map(([letter, place, name]) => (
            <li key={letter} className={place ? 'use-routes__end use-routes__end--set' : 'use-routes__end'}>
              <span className="use-routes__letter">{letter}</span>
              <span key={place?.id ?? ''} className="use-routes__place">
                {place ? (place.building?.name ?? `Point ${place.label}`) : `${name} not chosen yet`}
              </span>
              {place && (
                <button type="button" className="use-routes__icon-button" aria-label={`Choose another ${name.toLowerCase()}`} data-testid={`route-editor-${name.toLowerCase()}-clear-button`} onClick={() => set(letter === 'A' ? { from: null } : { to: null })}>
                  <IconX className="use-routes__icon" stroke={2} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ol>

        {from && to && (
          <>
            <div className="use-routes__sums" data-testid="route-editor-length-content">
              <span className="use-routes__sum">
                <span className="use-routes__figure">{usual ? <Count value={usual.metres} /> : '–'} m</span>
                Usual route
              </span>
              <span className="use-routes__sum use-routes__sum--special">
                <span className="use-routes__figure">{special ? <Count value={special.metres} /> : '–'} m</span>
                {special ? `Yours, ${extra === 0 ? 'the same length' : `${Math.abs(extra)} m ${extra > 0 ? 'longer' : 'shorter'}`}` : 'Yours'}
              </span>
            </div>
            <PanelPart title="Points on the way" note={<Count value={stops.length} />}>
              {stops.length === 0 ? (
                <p className="use-routes__empty">None yet. Press the round points on the map.</p>
              ) : (
                <ol className="use-routes__stops" data-testid="route-editor-stop-list">
                  {stops.map((stop, i) => (
                    <li key={stop.id} className="use-routes__stop" data-testid={`route-editor-stop-item-${stop.label}`}>
                      <span className="use-routes__letter use-routes__letter--stop">{i + 1}</span>
                      <span className="use-routes__place">{stop.label}</span>
                      <button type="button" className="use-routes__icon-button" aria-label={`Pass ${stop.label} earlier`} disabled={i === 0} data-testid={`route-editor-stop-earlier-button-${stop.label}`} onClick={() => move(i, -1)}>
                        <IconArrowUp className="use-routes__icon" stroke={2} aria-hidden="true" />
                      </button>
                      <button type="button" className="use-routes__icon-button" aria-label={`Pass ${stop.label} later`} disabled={i === stops.length - 1} data-testid={`route-editor-stop-later-button-${stop.label}`} onClick={() => move(i, 1)}>
                        <IconArrowDown className="use-routes__icon" stroke={2} aria-hidden="true" />
                      </button>
                      <button type="button" className="use-routes__icon-button" aria-label={`Take ${stop.label} off`} data-testid={`route-editor-stop-remove-button-${stop.label}`} onClick={() => press(stop)}>
                        <IconX className="use-routes__icon" stroke={2} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </PanelPart>
            <Tick label="Use it both ways" note={`Also from ${to.label} to ${from.label}.`} checked={draft.both_ways} onChange={(both_ways) => set({ both_ways })} data-testid="route-editor-both-ways-input" />
            <Tick label="Show it to students" note="When off, they get the usual route." checked={draft.is_active} onChange={(is_active) => set({ is_active })} data-testid="route-editor-active-input" />
            <Field label="Note for admins" value={draft.note} onChange={(note) => set({ note })} hint="Anyone could read this, so keep it harmless." data-testid="route-editor-note-input" />
          </>
        )}
        {draft.id && (
          <RemoveButton
            label="Delete route"
            testId="route-editor-remove"
            onRemove={() => {
              const id = draft.id!
              onDirty(false)
              discard()
              remove({ ids: [id], name: `The route from ${from?.label ?? '?'} to ${to?.label ?? '?'}`, commit: () => deleteRoute(id) })
            }}
          />
        )}
      </Panel>
    ) : (
      <Panel title="Special routes" note={loading ? <LoadingNote /> : 'Press a start and an end on the map. Pairs without a special route use the shortest way.'} testId="routes-panel">
        <AddButton label="Add a route" disabled={loading} onPress={() => open(EMPTY)} testId="routes-panel-add-button" />
        <Awaited waiting={loading} kind="route" count={3}>
          {campus.routes.length === 0 ? (
            <p className="use-routes__empty" data-testid="routes-panel-empty-message">
              No special routes yet, so students always get the shortest way.
            </p>
          ) : (
            <ul className="use-routes__rows" data-testid="routes-panel-list">
              {campus.routes.map((route, i) => {
                const [a, b] = [placeIn(campus, route.from_point_id), placeIn(campus, route.to_point_id)]
                return (
                  <Row key={route.id} phase={phaseOf(route.id)} className="use-routes__row" style={{ '--turn': Math.min(i, 12) } as CSSProperties}>
                    <button type="button" disabled={showing.isBusy(route)} className={showing.isOn(route) ? 'use-routes__open' : 'use-routes__open use-routes__open--off'} data-testid={`routes-panel-item-${route.id}`} onClick={() => open(draftOf(route))}>
                      <span className="use-routes__pair">
                        {a?.label ?? '?'}
                        {route.both_ways ? <IconArrowsExchange className="use-routes__icon" stroke={2} aria-label="and back to" /> : <IconArrowDown className="use-routes__icon use-routes__icon--onward" stroke={2} aria-label="to" />}
                        {b?.label ?? '?'}
                      </span>
                      <span className="use-routes__via">{showing.isOn(route) ? `Past ${route.stops.flatMap((id) => placeIn(campus, id)?.label ?? []).join(', ')}` : 'Hidden from students'}</span>
                    </button>
                    <Switch
                      label={`Show the route from ${a?.label ?? '?'} to ${b?.label ?? '?'} to students`}
                      on={showing.isOn(route)}
                      busy={showing.isBusy(route)}
                      onChange={(on) => void showing.turn(route, on, `the route from ${a?.label ?? '?'} to ${b?.label ?? '?'}`)}
                      data-testid={`routes-panel-shown-switch-${route.id}`}
                    />
                  </Row>
                )
              })}
            </ul>
          )}
        </Awaited>
      </Panel>
    ),
  }
}
