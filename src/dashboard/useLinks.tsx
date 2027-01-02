import { IconCheck, IconCopy, IconDownload, IconExternalLink, IconMap2, IconMapPin, IconMessageQuestion, IconRoute } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { linkTo, type ViewLink } from '../lib/viewLink'
import { Panel, PanelPart } from './components/Panel'
import { Picker } from './components/Picker'
import { QrCode } from './components/QrCode'
import { LoadingNote } from './components/Skeleton'
import { Tick } from './components/Tick'
import type { Campus, Place } from './lib/campus'
import { choicesOf, placeIn, placesOf, stepsOf, walk } from './lib/drawing'
import { downloadQr } from './lib/qr'
import type { Tools, TabView } from './lib/tools'
import { useStacked } from './lib/useSheet'
import './useLinks.css'

/** What a link can open. */
const KINDS = [
  { id: 'campus', label: 'Whole campus', icon: IconMap2 },
  { id: 'place', label: 'A place', icon: IconMapPin },
  { id: 'route', label: 'Directions', icon: IconRoute },
  { id: 'question', label: 'A question', icon: IconMessageQuestion },
] as const

const PANELS = [
  { id: 'none', label: 'Only the map' },
  { id: 'buildings', label: 'The list of buildings' },
  { id: 'directions', label: 'Directions' },
  { id: 'questions', label: 'The questions' },
  { id: 'activity', label: 'Activities' },
  { id: 'news', label: 'News' },
]
const MAPS = [
  { id: '3d', label: '3D' },
  { id: '2d', label: '2D' },
  { id: 'lite', label: 'Lite' },
]
/** For what a link leaves to whoever opens it. */
const OWN = 'own'
const THEMES = [
  { id: OWN, label: 'Their own' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]
const SEASONS = [
  { id: OWN, label: 'Their own' },
  { id: 'live', label: 'As it is now' },
  { id: 'winter', label: 'Winter' },
  { id: 'summer', label: 'Summer' },
  { id: 'rainy', label: 'Rainy' },
]
const CODES = [
  { id: 'shown', label: 'Shown' },
  { id: 'hidden', label: 'Hidden' },
]
/** In place of a start that is left open. */
const ANYWHERE = 'anywhere'

/** The places are ids in the database, as in the other tabs. */
type Draft = {
  kind: (typeof KINDS)[number]['id']
  panel: string
  place: string | null
  details: boolean
  from: string | null
  to: string | null
  question: string | null
  map: string
  theme: string
  season: string
  codes: string
}

const EMPTY: Draft = { kind: 'campus', panel: 'none', place: null, details: false, from: null, to: null, question: null, map: '3d', theme: OWN, season: OWN, codes: 'shown' }

/** Where the map is. While developing that is this computer, and otherwise the address that everybody knows. */
const SITE = ((!import.meta.env.DEV && (import.meta.env.VITE_SITE_URL as string | undefined)) || window.location.origin).replace(/\/+$/, '')
const LOCAL = /^https?:\/\/(localhost|127\.|\[::1\])/.test(SITE)

/** Whether visitors can see it. A hidden building is not on their map. */
const isSeen = ({ building }: Place) => building?.is_active ?? true

/** What the draft leads to, or what is still missing for that. */
function aimOf(campus: Campus, draft: Draft): { view: Partial<ViewLink>; name: string } | { missing: string } {
  const key = (id: string | null) => campus.places.find((p) => p.id === id && isSeen(p))?.key ?? null
  if (draft.kind === 'place') {
    const place = key(draft.place)
    if (!place) return { missing: 'Press a place on the map, or choose it by name.' }
    const building = placeIn(campus, draft.place)?.building
    return { view: { place, panel: draft.details && building ? 'details' : null }, name: place }
  }
  if (draft.kind === 'route') {
    const [from, to] = [key(draft.from), key(draft.to)]
    if (!to) return { missing: 'Press where the walk ends, or choose it by name.' }
    return { view: { panel: 'directions', from, to }, name: from ? `${from}-to-${to}` : `to-${to}` }
  }
  if (draft.kind === 'question') {
    const question = campus.questions.find((q) => q.id === draft.question && q.is_active)
    return question ? { view: { question: question.id }, name: 'question' } : { missing: 'Choose a question.' }
  }
  return { view: { panel: draft.panel === 'none' ? null : (draft.panel as ViewLink['panel']) }, name: 'map' }
}

/** The Links tab: builds an address that opens the map the way an admin wants, to copy or to print as a QR code. Nothing of it is saved, as the address says it all. */
export function useLinks(tools: Tools): TabView {
  const { campus, loading, say, show } = tools
  const [draft, setDraft] = useState<Draft>(EMPTY)
  /** Whether a place is being pressed on the map, for which the panel makes way on a phone. */
  const [choosing, setChoosing] = useState(false)
  const narrow = useStacked()
  /** The address that was copied last, to say so on its button. */
  const [copied, setCopied] = useState<string | null>(null)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }))

  const places = campus.places.filter(isSeen)
  const question = draft.kind === 'question' ? campus.questions.find((q) => q.id === draft.question) : undefined
  /** What the map of the dashboard shows of it. */
  const drawn = placesOf(
    campus,
    question
      ? { from: question.from_point_id, to: question.to_point_id, stops: question.via }
      : draft.kind === 'route'
        ? { from: draft.from, to: draft.to, stops: stopsFor(campus, draft.from, draft.to) }
        : { from: draft.kind === 'place' ? draft.place : null, to: null, stops: [] },
  )
  const line = walk(drawn.from, drawn.to, drawn.stops)
  /** Brings it into view on the map. */
  const look = (ids: (string | null)[]) => {
    const spots = ids.flatMap((id) => {
      const at = placeIn(campus, id)?.at
      return at ? [at] : []
    })
    if (spots.length > 0) show(spots)
  }

  const press = (place: Place) => {
    if (!isSeen(place)) return say('This building is hidden from students, so a link cannot lead there.')
    setChoosing(false)
    if (draft.kind !== 'route') {
      set({ kind: 'place', place: place.id })
      return
    }
    // The end comes first, as the start can be left open.
    if (!draft.to || draft.to === place.id) return set({ to: draft.to ? null : place.id })
    set({ from: draft.from === place.id ? null : place.id })
  }

  const aim = aimOf(campus, draft)
  const ready = 'view' in aim
  const address = ready
    ? linkTo(`${SITE}/`, {
        ...aim.view,
        map: draft.map === '3d' ? null : (draft.map as ViewLink['map']),
        theme: draft.theme === OWN ? null : (draft.theme as ViewLink['theme']),
        season: draft.season === OWN ? null : (draft.season as ViewLink['season']),
        codes: draft.codes === 'hidden' ? false : null,
      })
    : null

  const copy = async () => {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(address)
      say('The link is copied.')
    } catch {
      say('This browser does not let the page copy. Press the link to select it, then copy it yourself.')
    }
  }
  const download = async () => {
    if (!ready || !address) return
    try {
      await downloadQr(address, `campus-map-${aim.name}`)
    } catch (error) {
      say(error instanceof Error ? error.message : 'Something went wrong.')
    }
  }

  const asked = campus.questions.filter((q) => q.is_active)
  const pressable = draft.kind === 'place' || draft.kind === 'route'
  return {
    map: {
      selectedIds: [drawn.from, drawn.to].flatMap((p) => p?.building?.id ?? []),
      onPressBuilding: (building) => {
        const place = campus.places.find((p) => p.building?.id === building.id)
        if (place) press(place)
      },
      junctions: pressable ? campus.places.filter((p) => !p.building) : undefined,
      onPressJunction: press,
      // A building by itself is coloured, which is enough.
      steps: draft.kind === 'place' && drawn.from?.building ? undefined : stepsOf(drawn),
      lines: line ? [{ id: 'link', points: line.line, kind: 'custom' }] : [],
    },
    discard: () => setChoosing(false),
    needsMap: choosing,
    select: (buildingId) => {
      const place = campus.places.find((p) => p.building?.id === buildingId)
      if (place) set({ kind: 'place', place: place.id })
    },
    panel: (
      <Panel title="Links" note={loading ? <LoadingNote /> : 'Build a link that opens the map your way, and share it with students.'} testId="links-panel">
        <PanelPart title="What it opens">
          <div className="use-links__kinds" role="group" aria-label="What it opens">
            {KINDS.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" className={draft.kind === id ? 'use-links__kind use-links__kind--selected' : 'use-links__kind'} aria-pressed={draft.kind === id} data-testid={`links-panel-${id}-kind-button`} onClick={() => {
                  setChoosing(false)
                  set({ kind: id })
                }}>
                <Icon className="use-links__icon" stroke={2} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {draft.kind === 'campus' && <Picker label="Open beside the map" choices={PANELS} value={draft.panel} onPick={(panel) => set({ panel })} testId="links-panel-beside" />}
          {draft.kind === 'place' && (
            <>
              <Picker
                label="Place"
                choices={choicesOf(places)}
                value={draft.place}
                placeholder="Press the map, or choose"
                search="Name, code or point"
                onPick={(place) => {
                  set({ place })
                  look([place])
                }}
                testId="links-panel-place"
              />
              {drawn.from?.building && <Tick label="Open its details" note="With its rooms and floors." checked={draft.details} onChange={(details) => set({ details })} data-testid="links-panel-details-input" />}
            </>
          )}
          {draft.kind === 'route' && (
            <>
              <Picker
                label="End"
                choices={choicesOf(places.filter((p) => p.id !== draft.from))}
                value={draft.to}
                placeholder="Press the map, or choose"
                search="Name, code or point"
                onPick={(to) => {
                  set({ to })
                  look([draft.from, to])
                }}
                testId="links-panel-to"
              />
              <Picker
                label="Start"
                choices={[{ id: ANYWHERE, label: 'Students choose it' }, ...choicesOf(places.filter((p) => p.id !== draft.to))]}
                value={draft.from ?? ANYWHERE}
                search="Name, code or point"
                onPick={(id) => {
                  const from = id === ANYWHERE ? null : id
                  set({ from })
                  look([from, draft.to])
                }}
                testId="links-panel-from"
              />
            </>
          )}
          {pressable && narrow && (
            <button type="button" className="use-links__button" data-testid="links-panel-choose-button" onClick={() => setChoosing(true)}>
              <IconMapPin className="use-links__icon" stroke={2} aria-hidden="true" />
              Choose on the map
            </button>
          )}
          {draft.kind === 'question' &&
            (asked.length > 0 ? (
              <Picker
                label="Question"
                choices={asked.map(({ id, title, description }) => ({ id, label: title, also: description ?? '' }))}
                value={question?.id ?? null}
                placeholder="Choose a question"
                search="Words of the question"
                onPick={(id) => {
                  const chosen = asked.find((q) => q.id === id)
                  set({ question: id })
                  if (chosen) look([chosen.from_point_id, chosen.to_point_id])
                }}
                testId="links-panel-question"
              />
            ) : (
              <p className="use-links__hint" data-testid="links-panel-no-questions-message">
                No question is shown to visitors yet. Add one in the Routes tab.
              </p>
            ))}
        </PanelPart>
        <PanelPart title="How it looks">
          <div className="use-links__looks">
            <Picker label="Map" choices={MAPS} value={draft.map} onPick={(map) => set({ map })} testId="links-panel-map" />
            <Picker label="Theme" choices={THEMES} value={draft.theme} onPick={(theme) => set({ theme })} testId="links-panel-theme" />
            <Picker label="Weather" choices={SEASONS} value={draft.season} onPick={(season) => set({ season })} testId="links-panel-season" />
            <Picker label="Building codes" choices={CODES} value={draft.codes} onPick={(codes) => set({ codes })} testId="links-panel-codes" />
          </div>
        </PanelPart>
        <PanelPart title="Your link">
          {address ? (
            <>
              <p className="use-links__address" data-testid="links-panel-address-content">
                {address}
              </p>
              {LOCAL && <p className="use-links__hint">This address only works on this computer. Build the link on the public dashboard to share it.</p>}
              <div className="panel__actions">
                <button type="button" className="use-links__button use-links__button--main" data-testid="links-panel-copy-button" onClick={() => void copy()}>
                  {copied === address ? <IconCheck className="use-links__icon" stroke={2.25} aria-hidden="true" /> : <IconCopy className="use-links__icon" stroke={2} aria-hidden="true" />}
                  {copied === address ? 'Copied' : 'Copy link'}
                </button>
                <a className="use-links__button" href={address} target="_blank" rel="noopener" data-testid="links-panel-open-link">
                  <IconExternalLink className="use-links__icon" stroke={2} aria-hidden="true" />
                  Try it
                </a>
              </div>
              <div className="use-links__code">
                <QrCode text={address} label="QR code of the link" testId="links-panel-code-content" />
              </div>
              <button type="button" className="use-links__button" data-testid="links-panel-download-button" onClick={() => void download()}>
                <IconDownload className="use-links__icon" stroke={2} aria-hidden="true" />
                Download QR code
              </button>
            </>
          ) : (
            <p className="use-links__hint" role="status" data-testid="links-panel-missing-message">
              {ready ? '' : aim.missing}
            </p>
          )}
        </PanelPart>
      </Panel>
    ),
  }
}

/** The points that directions between two places go past, where an admin made a special route for them. */
function stopsFor(campus: Campus, from: string | null, to: string | null): string[] {
  const shown = campus.routes.filter((r) => r.is_active)
  const there = shown.find((r) => r.from_point_id === from && r.to_point_id === to)
  const back = shown.find((r) => r.both_ways && r.from_point_id === to && r.to_point_id === from)
  return there?.stops ?? back?.stops.toReversed() ?? []
}
