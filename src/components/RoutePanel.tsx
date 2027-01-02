import { IconAlertCircle, IconArrowsUpDown, IconRoute, IconSearch, IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Landmark } from '../data/campus'
import { answersTo, roomFor, useCampusData, type CampusQuestion } from '../lib/campusData'
import { lettersFor } from '../lib/landmarkIcons'
import { useMorph } from '../lib/motion'
import { JUNCTIONS, type Route, type RouteStop } from '../lib/routes'
import { Confetti } from './Confetti'
import { CodeGroup } from './CodeGroup'
import { RouteQuestions } from './RouteQuestions'
import { SignIcon } from './SignIcon'
import './RoutePanel.css'

/** One end of the route. */
export type RouteEnd = 'from' | 'to'

/** The two sides of the panel. They know nothing of each other's route. */
const SIDES = [
  { id: 'walk', label: 'Plan a walk', asking: false },
  { id: 'questions', label: 'Questions', asking: true },
] as const

type RoutePanelProps = {
  open: boolean
  onClose: () => void
  from: string | null
  to: string | null
  /** The end being chosen now, or null once both are. */
  choosing: RouteEnd | null
  onChoose: (end: RouteEnd | null) => void
  /** Only phones fold the panel. */
  folded: boolean
  onFold: (folded: boolean) => void
  onPick: (id: string) => void
  onSwap: () => void
  onClear: () => void
  route: Route | null
  /** What went wrong with the last pick, in words. `id` changes on every try. */
  problem: { id: number; text: string } | null
  savedIds: readonly string[]
  /** What admins have answered. Without any there is nothing but the directions. */
  questions: CampusQuestion[]
  /** Whether the questions show in place of the directions. */
  asking: boolean
  onAsking: (asking: boolean) => void
  /** The question whose answer is on the map. `route` is then its walk, if it has one and the paths still lead there. */
  question: CampusQuestion | null
  /** Null for going back to all of them. */
  onQuestion: (id: string | null) => void
  /** Plans a walk to the place that answers a question. */
  onWalkTo: (id: string) => void
}

const PROMPTS: Record<RouteEnd, string> = {
  from: 'Where do you start?',
  to: 'Where are you going?',
}

const TURNS: Record<RouteStop['turn'], string> = {
  left: 'Turn left',
  right: 'Turn right',
  straight: 'Go straight on',
}

function placeName(landmarks: Landmark[], id: string | null): string | null {
  if (!id) return null
  const landmark = landmarks.find((l) => l.id === id)
  if (!landmark) return `Point ${id}`
  // Shops, stops and cash machines share names, so say which.
  return ['store', 'stop', 'atm'].includes(landmark.use) ? `${landmark.name}, ${landmark.detail}` : landmark.name
}

const matches = (words: string, query: string) => words.toLowerCase().includes(query.trim().toLowerCase())

/** Digits that pop in one after another. */
function PoppingNumber({ value }: { value: number }) {
  return (
    <span className="route-panel__number" key={value}>
      <span className="route-panel__spoken">{value}</span>
      {[...String(value)].map((digit, i) => (
        <span key={i} className="route-panel__digit" style={{ animationDelay: `${0.15 + i * 0.07}s` }} aria-hidden="true">
          {digit}
        </span>
      ))}
    </span>
  )
}

/** How long a walk takes, and its steps. */
function Walk({ route, landmarks }: { route: Route; landmarks: Landmark[] }) {
  return (
    <>
      <div className="route-panel__summary">
        <span className="route-panel__success" aria-hidden="true">
          <svg className="route-panel__tick" viewBox="0 0 24 24">
            <path className="route-panel__tick-line" d="M5.5 12.5l4.3 4.3l8.7 -9.3" pathLength="1" />
          </svg>
          <Confetti />
        </span>
        <p className="route-panel__time">
          <PoppingNumber value={route.minutes} />
          <span className="route-panel__unit">min walk</span>
        </p>
        <p className="route-panel__distance">{route.metres.toLocaleString('en')} m</p>
      </div>
      <ol className="route-panel__steps" data-testid="route-panel-step-list">
        {route.stops.map((stop, i) => (
          <li key={`${stop.id}-${stop.after}`} className="route-panel__step" style={{ animationDelay: `${0.3 + Math.min(i, 9) * 0.05}s` }}>
            <span className="route-panel__stop">{stop.id}</span>
            <span className="route-panel__step-text">{TURNS[stop.turn]}</span>
            <span className="route-panel__step-distance">{stop.after} m</span>
          </li>
        ))}
        <li className="route-panel__step" style={{ animationDelay: `${0.3 + Math.min(route.stops.length, 9) * 0.05}s` }}>
          <span className="route-panel__stop route-panel__stop--end" aria-hidden="true" />
          <span className="route-panel__step-text">Arrive at {placeName(landmarks, route.to)}</span>
          <span className="route-panel__step-distance">{route.metres} m</span>
        </li>
      </ol>
    </>
  )
}

/** Asks where to start and where to go, then shows the way. */
export function RoutePanel({
  open,
  onClose,
  from,
  to,
  choosing,
  onChoose,
  folded,
  onFold,
  onPick,
  onSwap,
  onClear,
  route,
  problem,
  savedIds,
  questions,
  asking,
  onAsking,
  question,
  onQuestion,
  onWalkTo,
}: RoutePanelProps) {
  const [query, setQuery] = useState('')
  /** Text that was just cleared, kept for as long as it takes to dissolve. */
  const [cleared, setCleared] = useState<string | null>(null)
  const panel = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)

  const data = useCampusData()
  const { landmarks } = data

  const places = useMemo(() => {
    const found = data.landmarks.filter((l) => answersTo(data, l, query))
    // Saved places first; otherwise in the campus map's order.
    return [...found].sort((a, b) => Number(savedIds.includes(b.id)) - Number(savedIds.includes(a.id)))
  }, [data, query, savedIds])
  const junctions = useMemo(() => JUNCTIONS.filter((j) => matches(`point ${j.id}`, query)), [query])

  // The list of places folds by itself. The steps leave at once, so the sheet closes over them.
  useMorph(panel, open && route && (asking || !choosing) ? String(folded) : null)

  useEffect(() => {
    // Leave the keyboard down on phones, where the list is what people need to see.
    if (open && choosing && !asking && window.matchMedia('(hover: hover)').matches) search.current?.focus({ preventScroll: true })
  }, [open, choosing, asking])

  const pick = (id: string) => {
    setQuery('')
    onPick(id)
  }
  const clearSearch = () => {
    setCleared(query)
    setQuery('')
    search.current?.focus()
  }

  const listing = asking ? !question : choosing !== null
  const foldLabel = listing ? (folded ? 'Show list' : 'Use map') : folded ? 'Show steps' : 'Hide steps'
  const panelClass = ['route-panel', open && 'route-panel--open', folded && 'route-panel--folded', route && !listing && 'route-panel--following']
    .filter(Boolean)
    .join(' ')
  const planning = choosing ? PROMPTS[choosing] : route ? 'Follow the blue line' : 'Plan a walk'
  const answered = question && !question.to ? 'Here it is' : route ? 'Follow the blue line' : 'No path leads there now'
  const heading = asking ? (question ? answered : 'What are you looking for?') : planning
  const ends = [
    { end: 'from', label: 'Start', value: placeName(landmarks, from) },
    { end: 'to', label: 'Destination', value: placeName(landmarks, to) },
  ] as const

  const option = (id: string, name: string, detail: string, badge: Landmark | null) => {
    const letters = badge ? lettersFor(badge) : [id]
    return (
      <li key={id} className="route-panel__option">
        <button type="button" className="route-panel__option-button" data-testid={`route-panel-place-item-${id}`} onClick={() => pick(id)}>
          {letters.length > 1 ? (
            <CodeGroup className="route-panel__codes" codes={letters} />
          ) : (
            <span className={badge ? 'route-panel__badge' : 'route-panel__badge route-panel__badge--junction'}>
              {badge && letters.length === 0 ? <SignIcon of={badge} className="route-panel__badge-icon" stroke={1.75} /> : letters[0]}
            </span>
          )}
          <span className="route-panel__option-text">
            <span className="route-panel__option-name">{name}</span>
            <span className="route-panel__option-detail">{letters.length === 0 && badge?.codes ? [...badge.codes, detail].join(' · ') : detail}</span>
          </span>
        </button>
      </li>
    )
  }

  return (
    <aside
      ref={panel}
      id="route-panel-sheet"
      className={panelClass}
      aria-label="Directions"
      inert={!open}
      data-testid="route-panel-content"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <div className="route-panel__top">
        <h2 key={heading} className="route-panel__heading" aria-live="polite">
          {heading}
        </h2>
        {/* Without a route there is nothing to fold away. */}
        {(listing || route) && (
          <button type="button" className="route-panel__fold" data-testid="route-panel-fold-button" onClick={() => onFold(!folded)}>
            {foldLabel}
          </button>
        )}
        <button type="button" className="route-panel__close" data-testid="route-panel-close-button" onClick={onClose}>
          <IconX className="route-panel__close-icon" stroke={1.9} aria-hidden="true" />
          <span className="route-panel__close-label">Close</span>
        </button>
      </div>

      {questions.length > 0 && (
        <div className="route-panel__sides" role="group" aria-label="Directions or questions">
          {SIDES.map(({ id, label, asking: on }) => (
            <button
              key={id}
              type="button"
              className={on === asking ? 'route-panel__side route-panel__side--selected' : 'route-panel__side'}
              aria-pressed={on === asking}
              data-testid={`route-panel-${id}-side-button`}
              onClick={() => onAsking(on)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {asking ? (
        <RouteQuestions questions={questions} question={question} folded={folded} onPick={onQuestion} onBack={() => onQuestion(null)}>
          {question && !question.to && (
            <div className="route-panel__place" data-testid="route-panel-place-content">
              <p className="route-panel__place-name">{placeName(landmarks, question.from)}</p>
              <button type="button" className="route-panel__walk-to" data-testid="route-panel-walk-to-button" onClick={() => onWalkTo(question.from)}>
                <IconRoute className="route-panel__walk-to-icon" stroke={2} aria-hidden="true" />
                Directions to here
              </button>
            </div>
          )}
          {question?.to && (route ? <Walk route={route} landmarks={landmarks} /> : <p className="route-panel__lost" data-testid="route-panel-lost-message">Ask somebody on campus for the way.</p>)}
        </RouteQuestions>
      ) : (
        <>
          <div key={problem?.id} className={problem ? 'route-panel__ends route-panel__ends--wrong' : 'route-panel__ends'}>
            <div className="route-panel__fields">
              {ends.map(({ end, label, value }) => (
                <button
                  key={end}
                  type="button"
                  className={choosing === end ? 'route-panel__field route-panel__field--choosing' : 'route-panel__field'}
                  aria-expanded={choosing === end}
                  aria-controls="route-panel-picker"
                  data-testid={`route-panel-${end}-button`}
                  onClick={() => onChoose(choosing === end && from && to ? null : end)}
                >
                  <span className={end === 'from' ? 'route-panel__dot' : 'route-panel__dot route-panel__dot--end'} aria-hidden="true" />
                  <span className="route-panel__field-text">
                    <span className="route-panel__field-label">{label}</span>
                    <span key={value} className={value ? 'route-panel__value' : 'route-panel__value route-panel__value--empty'}>
                      {value ?? 'Choose'}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="route-panel__swap"
              aria-label="Swap start and destination"
              disabled={!from && !to}
              data-testid="route-panel-swap-button"
              onClick={onSwap}
            >
              <IconArrowsUpDown className="route-panel__swap-icon" stroke={1.75} aria-hidden="true" />
            </button>
          </div>

          {problem && (
            <p className="route-panel__problem" role="alert" data-testid="route-panel-error-message">
              <IconAlertCircle className="route-panel__problem-icon" stroke={2} aria-hidden="true" />
              {problem.text}
            </p>
          )}

          <div id="route-panel-picker" className={choosing ? 'route-panel__picker route-panel__picker--open' : 'route-panel__picker'} inert={!choosing}>
            <div className="route-panel__picker-inner">
              <div className="route-panel__search">
                <IconSearch className="route-panel__search-icon" stroke={1.75} aria-hidden="true" />
                <input
                  ref={search}
                  type="text"
                  className="route-panel__input"
                  value={query}
                  placeholder="Name, code, room or point"
                  aria-label="Search places"
                  autoComplete="off"
                  spellCheck={false}
                  data-testid="route-panel-search-input"
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    const first = places[0]?.id ?? junctions[0]?.id
                    if (event.key === 'Enter' && query && first) pick(first)
                  }}
                />
                {cleared !== null && (
                  <span className="route-panel__ghost" aria-hidden="true" onAnimationEnd={() => setCleared(null)}>
                    {cleared}
                  </span>
                )}
                {query && (
                  <button type="button" className="route-panel__erase" aria-label="Clear search" data-testid="route-panel-erase-button" onClick={clearSearch}>
                    <IconX className="route-panel__erase-icon" stroke={2} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="route-panel__options" data-testid="route-panel-place-list">
                {!query && <p className="route-panel__hint">Or press a building, a point such as A4, or any path on the map.</p>}
                <ul className="route-panel__group">{places.map((l) => {
                  const room = roomFor(data, l.id, query)
                  return option(l.id, l.name, room ? `Room ${room} is here` : l.detail, l)
                })}</ul>
                {junctions.length > 0 && (
                  <>
                    <h3 className="route-panel__group-title">Points on the map</h3>
                    <ul className="route-panel__group">{junctions.map((j) => option(j.id, `Point ${j.id}`, 'Where paths meet', null))}</ul>
                  </>
                )}
                {places.length === 0 && junctions.length === 0 && (
                  <p className="route-panel__hint" data-testid="route-panel-empty-message">
                    Nothing here is called that. Try a building name, a code such as SR, or a point such as A4.
                  </p>
                )}
              </div>
            </div>
          </div>

          {route && !choosing && (
            <div key={`${route.from}-${route.to}`} className="route-panel__result" data-testid="route-panel-result-content">
              <Walk route={route} landmarks={landmarks} />
              <button type="button" className="route-panel__clear" data-testid="route-panel-clear-button" onClick={onClear}>
                Clear route
              </button>
            </div>
          )}
        </>
      )}
    </aside>
  )
}
