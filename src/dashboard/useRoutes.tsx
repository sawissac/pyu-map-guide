import { IconArrowDown, IconArrowsExchange } from '@tabler/icons-react'
import { useEffect, useState, type CSSProperties } from 'react'
import type { MapPoint } from '../data/types'
import { Count } from './components/Count'
import { Field } from './components/Field'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { RemoveButton } from './components/RemoveButton'
import { RouteDrawing } from './components/RouteDrawing'
import { Row } from './components/Row'
import { SaveButton } from './components/SaveButton'
import { Awaited, LoadingNote } from './components/Skeleton'
import { Switch } from './components/Switch'
import { Tick } from './components/Tick'
import { deleteRoute, saveRoute, type RouteDraft } from './lib/api'
import type { CustomRoute, Place } from './lib/campus'
import { CANNOT, ledAlong, placesOf, pressed, stepsOf, turnedRound, walk, withEnd, type Drawing } from './lib/drawing'
import type { Tools, TabView } from './lib/tools'
import { useSaving } from './lib/useSaving'
import { useShowing } from './lib/useShowing'
import { useQuestions } from './useQuestions'
import './useRoutes.css'

const EMPTY: RouteDraft = { id: null, from: null, to: null, stops: [], both_ways: true, note: '', is_active: true }

const draftOf = (r: CustomRoute): RouteDraft => ({ id: r.id, from: r.from_point_id, to: r.to_point_id, stops: r.stops, both_ways: r.both_ways, note: r.note ?? '', is_active: r.is_active })

/** The Routes tab: the questions of visitors, each with its route, and the special routes. Either is drawn by pressing the start and the end on the map, then the points to walk past. */
export function useRoutes(tools: Tools): TabView {
  const { campus, loading, reload, guard, onDirty, say, show, remove, phaseOf } = tools
  const [draft, setDraft] = useState<RouteDraft | null>(null)
  const [first, setFirst] = useState<RouteDraft>(EMPTY)
  const { state, problem, fault, run, fail, clear } = useSaving()
  const showing = useShowing('custom_routes', tools)
  /** The route of what is pointed at in the list, which the map then shows. */
  const [peeked, setPeeked] = useState<Drawing | null>(null)
  const questions = useQuestions(tools, setPeeked)

  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    // While none is open, the word of whatever else is open stands.
    if (!draft) return
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, draft, onDirty])

  const { from, to, stops } = placesOf(campus, draft ?? peeked ?? EMPTY)
  const usual = walk(from, to)
  const special = stops.length > 0 ? walk(from, to, stops) : null

  const open = (next: RouteDraft) => {
    clear()
    setPeeked(null)
    setFirst(next)
    setDraft(next)
    const goal = placesOf(campus, next)
    const line = walk(goal.from, goal.to, goal.stops)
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

  /** Takes over what was drawn. */
  const draw = (next: Drawing) => {
    const now = draft ?? EMPTY
    if (!draft) setFirst(EMPTY)
    clear()
    const turned = next.from === now.to && next.to === now.from
    if (next.from && next.to && (next.from !== now.from || next.to !== now.to)) {
      const known = campus.routes.find(
        (r) => r.id !== now.id && ((r.from_point_id === next.from && r.to_point_id === next.to) || (r.both_ways && r.from_point_id === next.to && r.to_point_id === next.from)),
      )
      // What was drawn so far is not dropped for it.
      if (known && (now.id || now.stops.length > 0)) return say('There is already a route between these two.')
      if (known) {
        say('This route is there already, so here it is.')
        return open(draftOf(known))
      }
      const goal = placesOf(campus, next)
      const line = walk(goal.from, goal.to, goal.stops)
      if (line && !turned) show(line.line)
    }
    setDraft({ ...now, ...next })
  }
  const press = (place: Place) => {
    if (state === 'busy') return
    const next = pressed(campus, draft ?? EMPTY, place)
    if (next) draw(next)
    else say(CANNOT.building)
  }
  const pressRoad = (at: MapPoint) => {
    if (!draft || state === 'busy') return
    const next = ledAlong(campus, draft, at)
    if (!next || next === 'there') return say(next ? CANNOT.there : CANNOT.road)
    draw(next)
  }

  const save = () => {
    if (!draft || state === 'busy') return
    if (!from || !to) return fail('Press where it starts and ends on the map.')
    if (stops.length === 0) return fail('Press a road or a point that it should go along. Without one, students get the usual route.')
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

  const title = from && to ? `${from.label} to ${to.label}` : 'New route'
  const extra = usual && special ? special.metres - usual.metres : 0
  // One that is only pointed at shows by itself, without what it is measured against.
  const own = special ?? (draft ? null : usual)

  if (questions.editor) return questions.editor
  return {
    map: {
      selectedIds: [from, to].flatMap((p) => p?.building?.id ?? []),
      onPressBuilding: (building) => {
        const place = campus.places.find((p) => p.building?.id === building.id)
        if (place) press(place)
      },
      junctions: campus.places.filter((p) => !p.building),
      onPressJunction: press,
      onPressRoad: draft ? (_, at) => pressRoad(at) : undefined,
      steps: stepsOf({ from, to, stops }),
      lines: [...(usual && draft ? [{ id: 'usual', points: usual.line, kind: 'plain' as const }] : []), ...(own ? [{ id: 'special', points: own.line, kind: 'custom' as const }] : [])],
    },
    discard,
    select: () => {},
    needsMap: draft !== null && !(from && to),
    panel: draft ? (
      <Panel
        title={title}
        note={!from ? 'Press where it starts, or choose it by name.' : !to ? 'Now press where it ends, or choose it by name.' : 'Press the roads it should go along. Their order takes care of itself.'}
        onBack={() => guard(discard)}
        testId="route-editor"
        foot={
          <>
            <p key={fault} className={problem ? 'use-routes__state use-routes__state--wrong' : 'use-routes__state'} role="status">
              {problem ?? (dirty ? 'Not saved yet' : draft.id ? 'Everything is saved' : 'Nothing to save yet')}
            </p>
            <SaveButton type="button" state={state} words={['Save route', 'Saving', 'Saved']} festive={!first.id} disabled={!dirty} data-testid="route-editor-submit-button" onClick={save} />
          </>
        }
      >
        <RouteDrawing
          places={campus.places}
          from={from}
          to={to}
          stops={stops}
          empty="None yet. Press a road on the map, or one of the round points."
          onEnd={(end, id) => draw(withEnd(draft, end, id))}
          onClear={(end) => set({ [end]: null })}
          onSwap={() => draw(turnedRound(draft))}
          onMove={move}
          onRemove={press}
          testId="route-editor"
        >
          <div className="use-routes__sums" data-testid="route-editor-length-content">
            <span className="use-routes__sum">
              <span className="use-routes__figure">{usual ? <Count value={usual.metres} /> : '–'} m</span>
              {usual ? `Usual route, ${usual.minutes} min` : 'Usual route'}
            </span>
            <span className="use-routes__sum use-routes__sum--special">
              <span className="use-routes__figure">{special ? <Count value={special.metres} /> : '–'} m</span>
              {special ? `Yours, ${special.minutes} min, ${extra === 0 ? 'the same length' : `${Math.abs(extra)} m ${extra > 0 ? 'longer' : 'shorter'}`}` : 'Yours'}
            </span>
          </div>
        </RouteDrawing>
        {from && to && (
          <>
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
      <Panel title="Routes" note={loading ? <LoadingNote /> : 'What visitors ask, and the ways that directions take.'} testId="routes-panel">
        {questions.list}
        <PanelPart title="Special routes" note={<Count value={campus.routes.length} />}>
          <p className="use-routes__empty">Press a start and an end on the map. Pairs without a special route use the shortest way.</p>
          <AddButton label="Add a route" disabled={loading} onPress={() => open(EMPTY)} testId="routes-panel-add-button" />
          <Awaited waiting={loading} kind="route" count={3}>
            {campus.routes.length === 0 ? (
              <p className="use-routes__empty" data-testid="routes-panel-empty-message">
                No special routes yet, so students always get the shortest way.
              </p>
            ) : (
              <ul className="use-routes__rows" data-testid="routes-panel-list">
                {campus.routes.map((route, i) => {
                  const { from: a, to: b, stops: past } = placesOf(campus, draftOf(route))
                  const line = walk(a, b, past)
                  const peek = () => setPeeked(draftOf(route))
                  return (
                    <Row
                      key={route.id}
                      phase={phaseOf(route.id)}
                      className="use-routes__row"
                      style={{ '--turn': Math.min(i, 12) } as CSSProperties}
                      onPointerEnter={(event) => event.pointerType === 'mouse' && peek()}
                      onPointerLeave={() => setPeeked(null)}
                      onFocus={peek}
                      onBlur={() => setPeeked(null)}
                    >
                      <button type="button" disabled={showing.isBusy(route)} className={showing.isOn(route) ? 'use-routes__open' : 'use-routes__open use-routes__open--off'} data-testid={`routes-panel-item-${route.id}`} onClick={() => open(draftOf(route))}>
                        <span className="use-routes__pair">
                          {a?.label ?? '?'}
                          {route.both_ways ? <IconArrowsExchange className="use-routes__icon" stroke={2} aria-label="and back to" /> : <IconArrowDown className="use-routes__icon use-routes__icon--onward" stroke={2} aria-label="to" />}
                          {b?.label ?? '?'}
                        </span>
                        <span className="use-routes__via">{[!showing.isOn(route) && 'Hidden from students', line && `${line.minutes} min`, `past ${past.map(({ label }) => label).join(', ')}`].filter(Boolean).join(', ')}</span>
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
        </PanelPart>
      </Panel>
    ),
  }
}
