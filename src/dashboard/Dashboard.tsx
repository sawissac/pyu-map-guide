import { IconBuilding, IconBuildingPlus, IconCalendarEvent, IconLogout, IconMoon, IconRoute, IconSun, type TablerIcon } from '@tabler/icons-react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { Toast, type ToastMessage } from '../components/Toast'
import { ToolButton } from '../components/ToolButton'
import { setTheme, useTheme } from '../lib/theme'
import { CampusMap, type MapHandle } from './components/CampusMap'
import { Reveal } from './components/Reveal'
import { SignIn } from './components/SignIn'
import './Dashboard.css'
import { loadCampus } from './lib/api'
import type { Campus } from './lib/campus'
import { supabase } from './lib/supabase'
import type { TabId, Tools } from './lib/tools'
import { useAccess } from './lib/useAccess'
import { useActivity } from './useActivity'
import { useBuildings } from './useBuildings'
import { useRoutes } from './useRoutes'

const TABS: { id: TabId; label: string; icon: TablerIcon }[] = [
  { id: 'buildings', label: 'Buildings', icon: IconBuilding },
  { id: 'custom', label: 'Custom', icon: IconBuildingPlus },
  { id: 'routes', label: 'Routes', icon: IconRoute },
  { id: 'activity', label: 'Activity', icon: IconCalendarEvent },
]
/** Matches Dashboard.css: the panel's width with the space beside it. */
const PANEL = 26 * 16
const wide = window.matchMedia('(min-width: 861px)')
const subscribeWide = (listener: () => void) => {
  wide.addEventListener('change', listener)
  return () => wide.removeEventListener('change', listener)
}

const signOut = () => void supabase?.auth.signOut({ scope: 'local' })

/** The page at /dashboard. Only admins get past the sign-in, and the database checks every change again. */
export function Dashboard() {
  const { access, retry } = useAccess()
  if (!supabase) {
    return (
      <Message title="Not connected yet" text="Put the address and the publishable key of the Supabase project in .env, as VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY." />
    )
  }
  if (access.state === 'checking') return <Message title="One moment" text="Checking who you are." busy />
  if (access.state === 'out') {
    return (
      <main className="dashboard dashboard--closed">
        <SignIn />
      </main>
    )
  }
  if (access.state === 'stranger') {
    return <Message title="Not an admin" text={`${access.email} is signed in, but is not on the list of admins. Ask an admin to add you.`} action="Sign out" onAction={signOut} />
  }
  if (access.state === 'failed') return <Message title="No answer" text="The database could not be asked whether you are an admin. Its tables may not be set up yet." action="Try again" onAction={retry} />
  return <Desk email={access.email} />
}

type MessageProps = { title: string; text: string; busy?: boolean; action?: string; onAction?: () => void }

function Message({ title, text, busy = false, action, onAction }: MessageProps) {
  return (
    <main className="dashboard dashboard--closed">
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
    </main>
  )
}

function Desk({ email }: { email: string }) {
  const [campus, setCampus] = useState<Campus | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const load = useCallback(
    () =>
      loadCampus().then(setCampus, (error: unknown) => {
        setProblem(error instanceof Error ? error.message : 'Something went wrong.')
      }),
    [],
  )
  useEffect(() => {
    void load()
  }, [load])

  if (campus) return <Board campus={campus} onCampus={setCampus} email={email} />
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
  return (
    <main className="dashboard" aria-busy="true" data-testid="dashboard-loading-content">
      <div className="dashboard__map dashboard__map--loading" />
      <aside className="dashboard__panel">
        <div className="dashboard__skeleton">
          <p className="dashboard__text dashboard__text--shimmering" role="status">
            Loading the campus
          </p>
          {[62, 88, 74, 81, 58, 77].map((width) => (
            <span key={width} className="dashboard__bone" style={{ '--width': `${width}%` } as CSSProperties} />
          ))}
        </div>
      </aside>
    </main>
  )
}

function Board({ campus, onCampus, email }: { campus: Campus; onCampus: (campus: Campus) => void; email: string }) {
  const [tab, setTab] = useState<TabId>('buildings')
  const [message, setMessage] = useState<ToastMessage | null>(null)
  /** What to go on with once it is settled what happens to changes that are not saved. */
  const [held, setHeld] = useState<(() => void) | null>(null)
  const [nudge, setNudge] = useState(0)
  const dirty = useRef(false)
  const map = useRef<MapHandle>(null)
  const theme = useTheme()
  const beside = useSyncExternalStore(subscribeWide, () => wide.matches)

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

  const tools: Tools = {
    campus,
    reload: async () => {
      try {
        const fresh = await loadCampus()
        onCampus(fresh)
        return fresh
      } catch {
        throw new Error('It is saved, but the newest data did not load. Reload the page before you go on.')
      }
    },
    guard,
    onDirty,
    say,
    show: (points) => map.current?.show(points),
    open: (goal, buildingId) =>
      guard(() => {
        views[tab].discard()
        setTab(goal)
        views[goal].select(buildingId)
      }),
  }
  const views = { buildings: useBuildings(tools), custom: useBuildings(tools, true), routes: useRoutes(tools), activity: useActivity(tools) }
  const view = views[tab]
  const at = TABS.findIndex((t) => t.id === tab)

  return (
    <main className="dashboard">
      <div className="dashboard__map">
        <CampusMap ref={map} buildings={campus.buildings} inset={beside ? PANEL : 0} {...view.map} />
      </div>

      <header className="dashboard__bar">
        <h1 className="dashboard__brand">Campus map dashboard</h1>
        <nav className="dashboard__tabs" aria-label="What to change" style={{ '--at': at } as CSSProperties}>
          <span className="dashboard__glider" aria-hidden="true" />
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={id === tab ? 'dashboard__tab dashboard__tab--selected' : 'dashboard__tab'}
              aria-current={id === tab ? 'page' : undefined}
              data-testid={`dashboard-tab-button-${id}`}
              onClick={() => {
                if (id === tab) return
                guard(() => {
                  view.discard()
                  setTab(id)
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
        <ToolButton label={theme === 'dark' ? 'Light theme' : 'Dark theme'} icon={IconMoon} activeIcon={IconSun} active={theme === 'dark'} data-testid="dashboard-theme-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
        <ToolButton label={`Sign out ${email}`} icon={IconLogout} data-testid="dashboard-sign-out-button" onClick={() => guard(signOut)} />
      </div>

      <aside className="dashboard__panel" aria-label={TABS[at].label}>
        <div key={tab} className="dashboard__view">
          {view.panel}
        </div>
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

      <div className="dashboard__toast">
        <Toast message={message} onDone={() => setMessage(null)} />
      </div>
    </main>
  )
}
