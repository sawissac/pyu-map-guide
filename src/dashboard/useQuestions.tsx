import { IconArrowDown, IconArrowUp, IconMapPin, IconRoute } from '@tabler/icons-react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { MapPoint } from '../data/types'
import { Count } from './components/Count'
import { Area, Field } from './components/Field'
import { AddButton, Panel, PanelPart } from './components/Panel'
import { Picker } from './components/Picker'
import { RemoveButton } from './components/RemoveButton'
import { RouteDrawing } from './components/RouteDrawing'
import { Row } from './components/Row'
import { SaveButton } from './components/SaveButton'
import { Awaited } from './components/Skeleton'
import { Switch } from './components/Switch'
import { Tick } from './components/Tick'
import { deleteQuestion, orderQuestions, saveQuestion, type QuestionDraft } from './lib/api'
import type { Place, Question } from './lib/campus'
import { CANNOT, choicesOf, ledAlong, placesOf, pressed, stepsOf, turnedRound, walk, withEnd, type Drawing } from './lib/drawing'
import { settle } from './lib/heldDelete'
import type { Tools, TabView } from './lib/tools'
import { useSaving } from './lib/useSaving'
import { useStacked } from './lib/useSheet'
import { useShowing } from './lib/useShowing'
import './useQuestions.css'

/** What can answer a question. */
const KINDS = [
  { id: 'place', label: 'One place', icon: IconMapPin },
  { id: 'route', label: 'A route', icon: IconRoute },
] as const

const EMPTY: QuestionDraft = { id: null, title: '', description: '', kind: 'place', from: null, to: null, stops: [], is_active: true }

const draftOf = (q: Question): QuestionDraft => ({ id: q.id, title: q.title, description: q.description ?? '', kind: q.to_point_id ? 'route' : 'place', from: q.from_point_id, to: q.to_point_id, stops: q.via, is_active: q.is_active })

/** The questions of the Routes tab: what visitors ask, each answered by one place or by a route of its own. `list` is their part of the tab, and `editor` takes all of the tab while one is open. `onPeek` is told the answer of the one that is pointed at in the list. */
export function useQuestions(tools: Tools, onPeek: (drawing: Drawing | null) => void): { list: ReactNode; editor: TabView | null } {
  const { campus, loading, reload, guard, onDirty, say, show, remove, phaseOf } = tools
  const [draft, setDraft] = useState<QuestionDraft | null>(null)
  const [first, setFirst] = useState<QuestionDraft>(EMPTY)
  /** Whether the route is being drawn on the map, for which the panel makes way on a phone. */
  const [choosing, setChoosing] = useState(false)
  /** The order just chosen, until it is saved and read again. */
  const [order, setOrder] = useState<string[] | null>(null)
  const narrow = useStacked()
  const { state, problem, fault, run, fail, clear } = useSaving()
  const showing = useShowing('map_questions', tools)

  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    // While none is open, the word of whatever else is open stands.
    if (!draft) return
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, draft, onDirty])

  const routed = draft?.kind === 'route'
  // What was drawn of a route is kept while only its start counts, in case the other kind is picked again.
  const drawn = placesOf(campus, draft ? (routed ? draft : { from: draft.from, to: null, stops: [] }) : EMPTY)
  const { from, to, stops } = drawn
  const route = walk(from, to, stops)

  const open = (next: QuestionDraft) => {
    clear()
    onPeek(null)
    setChoosing(false)
    setFirst(next)
    setDraft(next)
    const goal = placesOf(campus, next)
    const line = walk(goal.from, goal.to, goal.stops)
    if (line) show(line.line)
    else if (goal.from) show([goal.from.at])
  }
  const discard = () => {
    clear()
    setChoosing(false)
    setDraft(null)
  }
  const set = (change: Partial<QuestionDraft>) => {
    clear()
    setDraft((d) => d && { ...d, ...change })
  }
  /** Takes over what was drawn. */
  const draw = (next: Drawing) => {
    if (!draft) return
    set(next)
    if (!next.from || !next.to) return
    setChoosing(false)
    // Only when its ends are new, as the map should hold still while points are added.
    const ends = [draft.from, draft.to]
    if (ends.includes(next.from) && ends.includes(next.to)) return
    const goal = placesOf(campus, next)
    const line = walk(goal.from, goal.to, goal.stops)
    if (line) show(line.line)
  }
  /** Takes another place as the answer. */
  const put = (id: string) => {
    const place = campus.places.find((p) => p.id === id)
    if (!place || state === 'busy') return
    set({ from: id, to: null, stops: [] })
    setChoosing(false)
    show([place.at])
  }
  const press = (place: Place) => {
    if (!draft || state === 'busy') return
    if (!routed) return put(place.id)
    const next = pressed(campus, draft, place)
    if (next) draw(next)
    else say(CANNOT.building)
  }
  const pressRoad = (at: MapPoint) => {
    if (!draft || state === 'busy') return
    if (!routed) {
      // A road stands for its nearest point.
      const near = ledAlong(campus, { from: null, to: null, stops: [] }, at)
      if (near && near !== 'there' && near.from) put(near.from)
      return
    }
    const next = ledAlong(campus, draft, at)
    if (!next || next === 'there') return say(next ? CANNOT.there : CANNOT.road)
    draw(next)
  }

  const save = () => {
    if (!draft || state === 'busy') return
    if (!draft.title.trim()) return fail('Write the question first.')
    if (!routed && !from) return fail('Press the place on the map, or choose it by name.')
    if (routed && (!from || !to)) return fail('Press where the route starts and ends on the map.')
    if (routed && !route) return fail('The paths do not connect these points.')
    void run(async () => {
      const last = Math.max(0, ...campus.questions.map((q) => q.position))
      const id = await saveQuestion(draft, last + 1)
      const saved = (await reload()).questions.find((q) => q.id === id)
      if (!saved) throw new Error('It is saved, but somebody has deleted it since.')
      setFirst(draftOf(saved))
      setDraft(draftOf(saved))
      say(saved.is_active ? `“${saved.title}” is on the map.` : `“${saved.title}” is saved. It is hidden from visitors.`)
    })
  }

  const listed = order ? campus.questions.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : campus.questions
  const move = async (i: number, by: number) => {
    const ids = listed.map((q) => q.id)
    ids.splice(i + by, 0, ...ids.splice(i, 1))
    setOrder(ids)
    try {
      await settle()
      await orderQuestions(ids)
      await reload()
    } catch (error) {
      say(error instanceof Error ? error.message : 'Something went wrong.')
    }
    setOrder(null)
  }

  const list = (
    <PanelPart title="Questions" note={<Count value={listed.length} />}>
      <p className="use-questions__empty">Visitors find these under Directions. Each one shows a place or a route.</p>
      <AddButton label="Add a question" disabled={loading} onPress={() => open(EMPTY)} testId="questions-panel-add-button" />
      <Awaited waiting={loading} kind="route" count={2}>
        {listed.length === 0 ? (
          <p className="use-questions__empty" data-testid="questions-panel-empty-message">
            No questions yet. Add one such as “Where is the library?”.
          </p>
        ) : (
          <ul className="use-questions__rows" data-testid="questions-panel-list">
            {listed.map((question, i) => {
              const ends = placesOf(campus, draftOf(question))
              const line = walk(ends.from, ends.to, ends.stops)
              const peek = () => onPeek(draftOf(question))
              return (
                <Row
                  key={question.id}
                  phase={phaseOf(question.id)}
                  className="use-questions__row"
                  style={{ '--turn': Math.min(i, 12) } as CSSProperties}
                  onPointerEnter={(event) => event.pointerType === 'mouse' && peek()}
                  onPointerLeave={() => onPeek(null)}
                  onFocus={peek}
                  onBlur={() => onPeek(null)}
                >
                  <button type="button" disabled={showing.isBusy(question)} className={showing.isOn(question) ? 'use-questions__open' : 'use-questions__open use-questions__open--off'} data-testid={`questions-panel-item-${question.id}`} onClick={() => open(draftOf(question))}>
                    <span className="use-questions__title">{question.title}</span>
                    {question.description && <span className="use-questions__description">{question.description}</span>}
                    <span className="use-questions__detail">
                      {[!showing.isOn(question) && 'Hidden from visitors', question.to_point_id ? `${ends.from?.label ?? '?'} to ${ends.to?.label ?? '?'}` : (ends.from?.building?.name ?? `Point ${ends.from?.label ?? '?'}`), line && `${line.minutes} min`].filter(Boolean).join(', ')}
                    </span>
                  </button>
                  {listed.length > 1 && (
                    <span className="use-questions__movers">
                      <button type="button" className="use-questions__mover" aria-label={`Move “${question.title}” up`} disabled={i === 0 || order !== null} data-testid={`questions-panel-earlier-button-${question.id}`} onClick={() => void move(i, -1)}>
                        <IconArrowUp className="use-questions__icon" stroke={2} aria-hidden="true" />
                      </button>
                      <button type="button" className="use-questions__mover" aria-label={`Move “${question.title}” down`} disabled={i === listed.length - 1 || order !== null} data-testid={`questions-panel-later-button-${question.id}`} onClick={() => void move(i, 1)}>
                        <IconArrowDown className="use-questions__icon" stroke={2} aria-hidden="true" />
                      </button>
                    </span>
                  )}
                  <Switch label={`Show “${question.title}” to visitors`} on={showing.isOn(question)} busy={showing.isBusy(question)} onChange={(on) => void showing.turn(question, on, `“${question.title}”`)} data-testid={`questions-panel-shown-switch-${question.id}`} />
                </Row>
              )
            })}
          </ul>
        )}
      </Awaited>
    </PanelPart>
  )
  if (!draft) return { list, editor: null }

  const missing = !draft.title.trim()
  const special = campus.routes.map((route) => {
    const ends = placesOf(campus, { from: route.from_point_id, to: route.to_point_id, stops: route.stops })
    const line = walk(ends.from, ends.to, ends.stops)
    return {
      id: route.id,
      label: `${ends.from?.label ?? '?'} to ${ends.to?.label ?? '?'}`,
      note: [line && `${line.minutes} min`, `past ${ends.stops.map(({ label }) => label).join(', ')}`].filter(Boolean).join(', '),
      also: `${ends.from?.building?.name ?? ''} ${ends.to?.building?.name ?? ''}`,
    }
  })
  const same = campus.routes.find((r) => r.from_point_id === draft.from && r.to_point_id === draft.to && r.stops.join() === draft.stops.join())
  /** Takes over a special route as it is now. What is changed here leaves that one alone. */
  const take = (id: string) => {
    const chosen = campus.routes.find((r) => r.id === id)
    if (chosen && state !== 'busy') draw({ from: chosen.from_point_id, to: chosen.to_point_id, stops: chosen.stops })
  }
  const answered = Boolean(from && (to || !routed))
  const editor: TabView = {
    map: {
      selectedIds: [from, to].flatMap((p) => p?.building?.id ?? []),
      onPressBuilding: (building) => {
        const place = campus.places.find((p) => p.building?.id === building.id)
        if (place) press(place)
      },
      junctions: campus.places.filter((p) => !p.building),
      onPressJunction: press,
      onPressRoad: (_, at) => pressRoad(at),
      steps: stepsOf(drawn),
      lines: route ? [{ id: 'answer', points: route.line, kind: 'custom' }] : [],
    },
    discard,
    // Nothing leads here from a building.
    select: () => {},
    needsMap: choosing && !answered,
    panel: (
      <Panel
        title={draft.id ? 'Question' : 'New question'}
        note={!routed ? (from ? 'This is the place visitors see. Press another one to change it.' : 'Press the place on the map, or choose it by name.') : !from ? 'Press where its route starts, or choose it by name.' : !to ? 'Now press where it ends, or choose it by name.' : 'Press the roads it should go along, if the shortest way will not do.'}
        onBack={() => guard(discard)}
        testId="question-editor"
        foot={
          <>
            <p key={fault} className={problem ? 'use-questions__state use-questions__state--wrong' : 'use-questions__state'} role="status" data-testid="question-editor-state-message">
              {problem ?? (dirty ? 'Not saved yet' : draft.id ? 'Everything is saved' : 'Nothing to save yet')}
            </p>
            <SaveButton type="button" state={state} words={['Save question', 'Saving', 'Saved']} festive={!first.id} disabled={!dirty} data-testid="question-editor-submit-button" onClick={save} />
          </>
        }
      >
        <Field label="Question" value={draft.title} onChange={(title) => set({ title })} clearable maxLength={120} placeholder="Where is the library?" autoComplete="off" problem={missing ? problem : null} fault={fault} data-testid="question-editor-title-input" />
        <Area label="Description" value={draft.description} onChange={(description) => set({ description })} maxLength={500} placeholder="Optional. Visitors read it with the answer." data-testid="question-editor-description-input" />
        <PanelPart title="Answer on the map">
          <div className="use-questions__kinds" role="group" aria-label="What the map shows">
            {KINDS.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" className={draft.kind === id ? 'use-questions__kind use-questions__kind--selected' : 'use-questions__kind'} aria-pressed={draft.kind === id} data-testid={`question-editor-${id}-kind-button`} onClick={() => set({ kind: id })}>
                <Icon className="use-questions__icon" stroke={2} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {!routed && <Picker label="Place" choices={choicesOf(campus.places)} value={from?.id ?? null} placeholder="Press the map, or choose" search="Name, code or point" onPick={put} testId="question-editor-place" />}
          {routed && special.length > 0 && <Picker label="Use a special route" choices={special} value={same?.id ?? null} placeholder="Choose one you made" search="Building, code or point" onPick={take} testId="question-editor-special" />}
          {routed && (
            <RouteDrawing
              places={campus.places}
              from={from}
              to={to}
              stops={stops}
              empty="None yet, so it is the shortest way. Press a road on the map to lead it along that."
              onEnd={(end, id) => draw(withEnd(draft, end, id))}
              onSwap={() => draw(turnedRound(draft))}
              onClear={(end) => {
                set({ [end]: null })
                setChoosing(true)
              }}
              onMove={(i, by) => {
                const next = [...draft.stops]
                next.splice(i + by, 0, ...next.splice(i, 1))
                set({ stops: next })
              }}
              onRemove={press}
              testId="question-editor"
            >
              <p className="use-questions__length" data-testid="question-editor-length-content">
                {route ? `${route.metres.toLocaleString('en')} m, ${route.minutes} min walk` : 'The paths do not connect these points.'}
              </p>
            </RouteDrawing>
          )}
          {!answered && narrow && (
            <button type="button" className="use-questions__choose" data-testid="question-editor-choose-button" onClick={() => setChoosing(true)}>
              Choose on the map
            </button>
          )}
        </PanelPart>
        <Tick label="Show it on the map" note="Visitors find it under Directions." checked={draft.is_active} onChange={(is_active) => set({ is_active })} data-testid="question-editor-active-input" />
        {draft.id && (
          <RemoveButton
            label="Delete question"
            testId="question-editor-remove"
            onRemove={() => {
              const id = draft.id!
              const name = `“${first.title}”`
              onDirty(false)
              discard()
              remove({ ids: [id], name, commit: () => deleteQuestion(id) })
            }}
          />
        )}
      </Panel>
    ),
  }
  return { list, editor }
}
