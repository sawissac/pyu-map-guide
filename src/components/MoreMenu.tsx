import { IconBallFootball, IconCamera, IconHelp, IconMoon, IconStackFront, IconTag, type TablerIcon } from '@tabler/icons-react'
import type { DragMode } from '../lib/shots'
import './MoreMenu.css'

const DRAG_MODES: { id: DragMode; label: string }[] = [
  { id: 'move', label: 'Move' },
  { id: 'rotate', label: 'Rotate' },
]

type MoreMenuProps = {
  /** Someone is out exploring. The map's own settings wait until they are back. */
  roaming: boolean
  /** The flat map only slides, and is seen from above already. */
  flat: boolean
  onExplore: () => void
  onAbove: () => void
  onScreenshot: () => void
  onHelp: () => void
  showCodes: boolean
  onShowCodes: (show: boolean) => void
  dark: boolean
  onDark: (dark: boolean) => void
  dragMode: DragMode
  onDragMode: (mode: DragMode) => void
  /** Called before anything that leads away from the menu. Settings leave it open. */
  onClose: () => void
}

/** What is needed now and then: things to do first, then settings, then help. */
export function MoreMenu({
  roaming,
  flat,
  onExplore,
  onAbove,
  onScreenshot,
  onHelp,
  showCodes,
  onShowCodes,
  dark,
  onDark,
  dragMode,
  onDragMode,
  onClose,
}: MoreMenuProps) {
  const action = (label: string, Icon: TablerIcon, testId: string, act: () => void) => (
    <button
      type="button"
      className="more-menu__row"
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
      <div className="more-menu__group">
        {!roaming && action('Explore as a ball or bird', IconBallFootball, 'app-character-button', onExplore)}
        {!roaming && !flat && action('Look from above', IconStackFront, 'shot-picker-above-button', onAbove)}
        {action('Take a screenshot', IconCamera, 'app-screenshot-button', onScreenshot)}
      </div>
      <div className="more-menu__group">
        {!roaming && setting('Building codes', IconTag, 'map-labels-codes-button', showCodes, onShowCodes)}
        {setting('Dark mode', IconMoon, 'app-theme-button', dark, onDark)}
        {!roaming && !flat && (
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
      <div className="more-menu__group">{action('Help', IconHelp, 'app-help-button', onHelp)}</div>
    </div>
  )
}
