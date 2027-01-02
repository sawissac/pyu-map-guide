import { IconBallFootball, IconCamera, IconCopyright, IconHelp, IconLayoutNavbar, IconMaximize, IconMoon, IconPolygon, IconStackFront, IconTag, type TablerIcon } from '@tabler/icons-react'
import { CAN_FILL_SCREEN, setFullScreen, useFullScreen } from '../lib/fullScreen'
import type { DragMode } from '../lib/shots'
import { setSeason, useSeason, type Season } from '../lib/weather'
import type { CSSProperties } from 'react'
import './MoreMenu.css'

const DRAG_MODES: { id: DragMode; label: string }[] = [
  { id: 'move', label: 'Move' },
  { id: 'rotate', label: 'Rotate' },
]

/** By default the map has the weather there is at the campus. */
const SEASONS: { id: Season; label: string }[] = [
  { id: 'live', label: 'Default' },
  { id: 'winter', label: 'Winter' },
  { id: 'summer', label: 'Summer' },
  { id: 'rainy', label: 'Rainy' },
]

type MoreMenuProps = {
  /** Someone is out exploring. The map's own settings wait until they are back. */
  roaming: boolean
  /** The flat map only slides, and is seen from above already. */
  flat: boolean
  onExplore: () => void
  onAbove: () => void
  onPhoto: () => void
  onHelp: () => void
  onCredits: () => void
  showCodes: boolean
  onShowCodes: (show: boolean) => void
  /** Whether the title, the music and the temperature show. Null where they always do. */
  topMenu: boolean | null
  onTopMenu: (show: boolean) => void
  dark: boolean
  onDark: (dark: boolean) => void
  /** Whether the map shows the polygons it is built of. Null where that cannot be asked for. */
  polygons: boolean | null
  onPolygons: (show: boolean) => void
  dragMode: DragMode
  onDragMode: (mode: DragMode) => void
  /** Called before anything that leads away from the menu. Settings leave it open. */
  onClose: () => void
}

/** What is needed now and then: things to do first, then settings, then help and credits. */
export function MoreMenu({
  roaming,
  flat,
  onExplore,
  onAbove,
  onPhoto,
  onHelp,
  onCredits,
  showCodes,
  onShowCodes,
  topMenu,
  onTopMenu,
  dark,
  onDark,
  polygons,
  onPolygons,
  dragMode,
  onDragMode,
  onClose,
}: MoreMenuProps) {
  const fullScreen = useFullScreen()
  const season = useSeason()
  const at = SEASONS.findIndex(({ id }) => id === season)
  /** Two of these make a row, or a wide one alone. */
  const action = (label: string, Icon: TablerIcon, testId: string, act: () => void, wide = false) => (
    <button
      type="button"
      className={wide ? 'more-menu__tile more-menu__tile--wide' : 'more-menu__tile'}
      data-testid={testId}
      onClick={() => {
        onClose()
        act()
      }}
    >
      <Icon className="more-menu__icon" stroke={1.75} aria-hidden="true" />
      {label}
    </button>
  )
  const setting = (label: string, Icon: TablerIcon, testId: string, on: boolean, change: (on: boolean) => void) => (
    <button type="button" className="more-menu__row" role="switch" aria-checked={on} data-testid={testId} onClick={() => change(!on)}>
      <Icon className="more-menu__icon" stroke={1.75} aria-hidden="true" />
      {label}
      <span className={on ? 'more-menu__switch more-menu__switch--on' : 'more-menu__switch'} aria-hidden="true" />
    </button>
  )

  return (
    <div className="more-menu">
      <div className="more-menu__group more-menu__group--tiles">
        {!roaming && action('Explore as a person, ball or bird', IconBallFootball, 'app-character-button', onExplore, true)}
        {!roaming && !flat && action('Look from above', IconStackFront, 'shot-picker-above-button', onAbove)}
        {action('Take a photo', IconCamera, 'app-photo-button', onPhoto, roaming || flat)}
      </div>
      <div className="more-menu__group">
        {!roaming && setting('Building codes', IconTag, 'map-labels-codes-button', showCodes, onShowCodes)}
        {topMenu !== null && setting('Top menu', IconLayoutNavbar, 'more-menu-top-menu-button', topMenu, onTopMenu)}
        {setting('Dark mode', IconMoon, 'app-theme-button', dark, onDark)}
        {CAN_FILL_SCREEN && setting('Full screen', IconMaximize, 'more-menu-full-screen-button', fullScreen, setFullScreen)}
        {polygons !== null && setting('Polygons', IconPolygon, 'more-menu-polygons-button', polygons, onPolygons)}
      </div>
      {/* The flat map has no weather, and only slides. */}
      {!flat && (
        <div className="more-menu__group more-menu__group--joined">
          <div className="more-menu__choice" role="group" aria-labelledby="more-menu-weather">
            <span id="more-menu-weather" className="more-menu__label">
              Weather
            </span>
            <span
              className="more-menu__options more-menu__options--seasons"
              style={{ '--across': at % 2, '--down': Math.floor(at / 2) } as CSSProperties}
            >
              {SEASONS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  className={id === season ? 'more-menu__option more-menu__option--selected' : 'more-menu__option'}
                  aria-pressed={id === season}
                  data-testid={`more-menu-weather-${id}-button`}
                  onClick={() => setSeason(id)}
                >
                  {label}
                </button>
              ))}
            </span>
          </div>
          {!roaming && (
            <div className="more-menu__choice" role="group" aria-labelledby="more-menu-drag">
              <span id="more-menu-drag" className="more-menu__label">
                Drag to
              </span>
              <span className={dragMode === 'rotate' ? 'more-menu__options more-menu__options--rotating' : 'more-menu__options'}>
                {DRAG_MODES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={id === dragMode ? 'more-menu__option more-menu__option--selected' : 'more-menu__option'}
                    aria-pressed={id === dragMode}
                    data-testid={`drag-picker-${id}-button`}
                    onClick={() => onDragMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </div>
          )}
        </div>
      )}
      <div className="more-menu__group more-menu__group--tiles">
        {action('Help', IconHelp, 'app-help-button', onHelp)}
        {action('Credits', IconCopyright, 'more-menu-credits-button', onCredits)}
      </div>
    </div>
  )
}
