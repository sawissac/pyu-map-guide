import { IconBook2, IconBuilding, IconBuildingPlus, IconCalendarEvent, IconConfetti, IconLink, IconLogout, IconMap, IconMoon, IconRoute, IconSpeakerphone, IconSun, type TablerIcon } from '@tabler/icons-react'
import { parseAsStringLiteral, useQueryState } from 'nuqs'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Toast, type ToastMessage } from '../components/Toast'
import { ToolButton, ToolLink } from '../components/ToolButton'
import { setTheme, useTheme } from '../lib/theme'
import { CampusMap, type MapHandle } from './components/CampusMap'
import { Gate } from './components/Gate'
import { Reveal } from './components/Reveal'
import { CodesPanel } from './components/CodesPanel'
import { SignIn } from './components/SignIn'
import { SignOutDialog } from './components/SignOutDialog'
import { UndoToast } from './components/UndoToast'
import './Dashboard.css'
import { loadCampus } from './lib/api'
import { NO_CAMPUS, type Campus } from './lib/campus'
import { supabase } from './lib/supabase'
import type { TabId, Tools } from './lib/tools'
import { useAccess } from './lib/useAccess'
import { useRemoval } from './lib/useRemoval'
import { freeOf, useSheet, useStacked, type Stop } from './lib/useSheet'
import { useActivity } from './useActivity'
import { useAnnouncements } from './useAnnouncements'
import { useBuildings } from './useBuildings'
import { useCourses } from './useCourses'
import { useLinks } from './useLinks'
import { useParties } from './useParties'
import { useRoutes } from './useRoutes'

const TABS: { id: TabId; label: string; icon: TablerIcon }[] = [
  { id: 'buildings', label: 'Buildings', icon: IconBuilding },
  { id: 'custom', label: 'Custom', icon: IconBuildingPlus },
  { id: 'routes', label: 'Routes', icon: IconRoute },
  { id: 'activity', label: 'Activity', icon: IconCalendarEvent },
  { id: 'courses', label: 'Courses', icon: IconBook2 },
  { id: 'announcements', label: 'News', icon: IconSpeakerphone },
  { id: 'party', label: 'Party', icon: IconConfetti },
  { id: 'links', label: 'Links', icon: IconLink },
]
/** The address says which tab is open, so that a reload or a bookmark comes back to it. */
const TAB = parseAsStringLiteral(TABS.map(({ id }) => id)).withDefault('buildings')
/** These have a table in place of the map. */
const TABLES: TabId[] = ['courses', 'announcements']

/** In a low window not all tabs are in sight. */
const bringIntoView = (tab: HTMLElement | null) => tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' })

const signOut = () => void supabase?.auth.signOut({ scope: 'local' })

/** What a press on the panel's grip does, on a phone. */
const GRIP: Record<Stop, { label: string; next: Stop }> = {
  low: { label: 'Open the panel', next: 'mid' },
  mid: { label: 'Make the panel taller', next: 'full' },
  full: { label: 'Fold the panel, to see the map', next: 'low' },
}

/** The page at /dashboard. Only admins get past the sign-in, and the database checks every change again. */
export function Dashboard() {
  const { access, retry } = useAccess()
  if (!supabase) {
    return (
      <Message title="Not connected yet" text="Put the address and the publishable key of the Supabase project in .env, as VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY." />
    )
  }
  // One and the same from here on, or it would come in twice, the second time the list of admins has answered.
  if (access.state === 'admin' || (access.state === 'checking' && access.signedIn)) return <Desk email={access.state === 'admin' ? access.email : null} />
  if (access.state === 'checking') return <Message title="One moment" text="Checking who you are." busy />
  if (access.state === 'out') {
    return (
      <Gate>
        <SignIn closed={access.closed} />
      </Gate>
    )
  }
  if (access.state === 'stranger') {
    return <Message title="Not an admin" text={`${access.email} is signed in, but is not on the list of admins. Ask an admin to add you.`} action="Sign out" onAction={signOut} />
  }
  if (access.state === 'failed') return <Message title="No answer" text="The database could not be asked whether you are an admin. Its tables may not be set up yet." action="Try again" onAction={retry} />
}

type MessageProps = { title: string; text: string; busy?: boolean; action?: string; onAction?: () => void }

function Message({ title, text, busy = false, action, onAction }: MessageProps) {
  return (
    <Gate plain={busy}>
      <section className="dashboard__message" role="status" data-testid="dashboard-message-content">
        <h1 className="dashboard__heading">
          <Reveal text={title} />
        </h1>
        <p className={busy ? 'dashboard__text dashboard__text--shimmering' : 'dashboard__text'}>{text}</p>
        {action && (
          <button type="button" className="dashboard__action" data-testid="dashboard-message-button" onClick={onAction}>
            {action}
          </button>
        )}
      </section>
    </Gate>
  )
}

/** Loads the campus. The dashboard is there from the start, and fills in once it has. `email` is null while it is still asked whether they are an admin. */
function Desk({ email }: { email: string | null }) {
  const [campus, setCampus] = useState<Campus | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const admin = email !== null
  const load = useCallback(
    () =>
      loadCampus().then(setCampus, (error: unknown) => {
        setProblem(error instanceof Error ? error.message : 'Something went wrong.')
      }),
    [],
  )
  useEffect(() => {
    if (admin) void load()
  }, [admin, load])

  if (problem) {
    return (
      <Message
        title="Nothing loaded"
        text={problem}
        action="Try again"
        onAction={() => {
          setProblem(null)
          void load()
        }}
      />
    )
  }
  return <Board campus={campus} onCampus={setCampus} email={email} />
}

type BoardProps = {
  /** Null until it has loaded. */
  campus: Campus | null
  onCampus: (campus: Campus) => void
  /** Null until it is known that they are an admin. */
  email: string | null
}

function Board({ campus: loaded, onCampus, email }: BoardProps) {
  const [tab, setTab] = useQueryState('tab', TAB)
  const [message, setMessage] = useState<ToastMessage | null>(null)
  /** What to go on with once it is settled what happens to changes that are not saved. */
  const [held, setHeld] = useState<(() => void) | null>(null)
  const [nudge, setNudge] = useState(0)
  /** Whether signing out is being asked about, and what it would cost. */
  const [leaving, setLeaving] = useState<{ unsaved: boolean } | null>(null)
  const dirty = useRef(false)
  const map = useRef<MapHandle>(null)
  const theme = useTheme()
  const beside = !useStacked()
  const { stop, setStop, raise, lower, sheet, handlers } = useSheet(TABLES.includes(tab) ? 'full' : 'mid')

  const onDirty = useCallback((is: boolean) => {
    dirty.current = is
    if (!is) setHeld(null)
  }, [])
  const say = useCallback((text: string) => setMessage((last) => ({ id: (last?.id ?? 0) + 1, text })), [])
  const guard = (go: () => void) => {
    if (!dirty.current) return go()
    setHeld(() => go)
    setNudge((n) => n + 1)
  }

  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [])

  const reload = async () => {
    try {
      const fresh = await loadCampus()
      onCampus(fresh)
      return fresh
    } catch {
      throw new Error('It is saved, but the newest data did not load. Reload the page before you go on.')
    }
  }
  const loading = loaded === null
  /** Whether all codes are listed in the sidebar. What was open there stays behind them as it is. */
  const [seeingCodes, setSeeingCodes] = useState(false)
  /** The button that opened them. */
  const codesFrom = useRef<Element | null>(null)
  const leaveCodes = () => {
    setSeeingCodes(false)
    // It can only take the focus once it is back.
    requestAnimationFrame(() => codesFrom.current instanceof HTMLElement && codesFrom.current.focus({ preventScroll: true }))
  }
  const { left: campus, phaseOf, remove, undo, undoable } = useRemoval({ campus: loaded ?? NO_CAMPUS, reload, say })
  const tools: Tools = {
    campus,
    loading,
    reload,
    remove: (removal) => {
      setMessage(null)
      remove(removal)
    },
    phaseOf,
    guard,
    onDirty,
    say,
    show: (points) => {
      lower()
      map.current?.show(points)
    },
    open: (goal, buildingId) =>
      guard(() => {
        views[tab].discard()
        void setTab(goal)
        views[goal].select(buildingId)
      }),
    seeCodes: () => {
      codesFrom.current = document.activeElement
      setSeeingCodes(true)
    },
  }
  const views = { buildings: useBuildings(tools), custom: useBuildings(tools, true), routes: useRoutes(tools), activity: useActivity(tools), courses: useCourses(tools), announcements: useAnnouncements(tools), party: useParties(tools), links: useLinks(tools) }
  const view = views[tab]
  const at = TABS.findIndex((t) => t.id === tab)
  const needsMap = view.needsMap ?? false
  /** The panel makes way while something is to be pressed on the map, and comes back after. */
  const [madeWay, setMadeWay] = useState(false)
  if (needsMap !== madeWay) {
    setMadeWay(needsMap)
    setStop(needsMap ? 'low' : 'mid')
  }

  return (
    <main className="dashboard" aria-label="Campus map dashboard" aria-busy={loading}>
      <div className="dashboard__map" data-sheet-room inert={Boolean(view.stage)}>
        <CampusMap
          ref={map}
          buildings={campus.buildings}
          loading={loading}
          isGoing={(id) => phaseOf(id) === 'going'}
          freeOf={freeOf}
          {...view.map}
          onPressBuilding={(building) => {
            setSeeingCodes(false)
            view.map.onPressBuilding(building)
            if (!needsMap) raise()
          }}
          onPlace={
            view.map.onPlace &&
            ((spot) => {
              view.map.onPlace?.(spot)
              // The panel comes back, maybe right over it.
              if (!beside) map.current?.show([spot])
            })
          }
        />
      </div>
      {view.stage && <div className="dashboard__stage">{beside && view.stage}</div>}

      <header className="dashboard__bar">
        <nav className="dashboard__tabs" aria-label="What to change" style={{ '--at': at, '--tabs': TABS.length } as CSSProperties}>
          <span className="dashboard__glider" aria-hidden="true" />
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              ref={id === tab ? bringIntoView : undefined}
              type="button"
              className={id === tab ? 'dashboard__tab dashboard__tab--selected' : 'dashboard__tab'}
              aria-current={id === tab ? 'page' : undefined}
              data-testid={`dashboard-tab-button-${id}`}
              onClick={() => {
                raise()
                setSeeingCodes(false)
                if (id === tab) return
                guard(() => {
                  view.discard()
                  void setTab(id)
                  // There is no map behind it to leave in sight.
                  if (views[id].stage) setStop('full')
                })
              }}
            >
              <Icon className="dashboard__icon" stroke={1.9} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="dashboard__tools" role="group" aria-label="You and the page">
        {/* In a tab of its own, so that what is being changed here stays as it is. */}
        <ToolLink label="Open the map" icon={IconMap} tipSide={beside ? 'right' : 'left'} href="/" target="_blank" rel="noopener" data-testid="dashboard-map-link" />
        <ToolButton label={theme === 'dark' ? 'Light theme' : 'Dark theme'} icon={IconMoon} activeIcon={IconSun} active={theme === 'dark'} tipSide={beside ? 'right' : 'left'} data-testid="dashboard-theme-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
        <ToolButton label={email ? `Sign out ${email}` : 'Sign out'} disabled={!email} icon={IconLogout} tipSide={beside ? 'right' : 'left'} data-testid="dashboard-sign-out-button" aria-haspopup="dialog" onClick={() => setLeaving({ unsaved: dirty.current })} />
      </div>

      <aside ref={sheet} className={`dashboard__panel dashboard__panel--${stop}`} aria-label={TABS[at].label} {...handlers}>
        <button type="button" className="dashboard__grip" data-grip aria-label={GRIP[stop].label} data-testid="dashboard-grip-button" onClick={() => setStop(GRIP[stop].next)}>
          <span className="dashboard__bead" aria-hidden="true" />
        </button>
        <div key={tab} className={seeingCodes ? 'dashboard__view dashboard__view--behind' : 'dashboard__view'}>
          {view.panel}
        </div>
        {seeingCodes && (
          <div className="dashboard__view" onKeyDown={(event) => event.key === 'Escape' && leaveCodes()}>
            <CodesPanel
              tools={tools}
              onPick={(id) => {
                // Its form is open already, maybe with changes in it.
                if ((tab === 'buildings' || tab === 'custom') && view.map.selectedIds.includes(id)) return leaveCodes()
                setSeeingCodes(false)
                tools.open('buildings', id)
              }}
              onBack={leaveCodes}
            />
          </div>
        )}
        {held && (
          <div key={nudge} className="dashboard__held" role="alertdialog" aria-label="Changes that are not saved" data-testid="dashboard-unsaved-content">
            <p className="dashboard__question">You have changes that are not saved.</p>
            <div className="dashboard__row">
              <button type="button" className="dashboard__action" autoFocus data-testid="dashboard-unsaved-keep-button" onClick={() => setHeld(null)}>
                Keep editing
              </button>
              <button
                type="button"
                className="dashboard__action dashboard__action--quiet"
                data-testid="dashboard-unsaved-discard-button"
                onClick={() => {
                  dirty.current = false
                  setHeld(null)
                  held()
                }}
              >
                Drop them
              </button>
            </div>
          </div>
        )}
      </aside>

      {leaving && email && <SignOutDialog email={email} unsaved={leaving.unsaved} onClose={() => setLeaving(null)} />}

      <div className="dashboard__toast">
        <Toast message={message} onDone={() => setMessage(null)} />
        {undoable && <UndoToast key={undoable.ids.join()} name={undoable.name} many={undoable.ids.length > 1} onUndo={undo} />}
      </div>
    </main>
  )
}
