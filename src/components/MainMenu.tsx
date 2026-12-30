import { IconDots, IconX, type TablerIcon } from '@tabler/icons-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { useMorph } from '../lib/motion'
import './MainMenu.css'

export type MainMenuItem = {
  id: string
  label: string
  icon: TablerIcon
  /** Whether what it opens is open. Left out for one that opens nothing. */
  open?: boolean
  /** Element id of what it opens. */
  controls?: string
  testId: string
  ref?: Ref<HTMLButtonElement>
  onPick: () => void
}

type MainMenuProps = {
  items: MainMenuItem[]
  /** Keeps it upright on a phone, where it is a bar otherwise. */
  upright?: boolean
  /** Whether More is open. */
  open: boolean
  onOpen: (open: boolean) => void
  /** What is under More. It is given a way to close itself. */
  more: (close: () => void) => ReactNode
}

/** The one menu of the map: a few buttons with their names, and the rest under More. Upright, or a bar on a phone. */
export function MainMenu({ items, upright = false, open, onOpen, more }: MainMenuProps) {
  const menu = useRef<HTMLElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)
  const moreBox = useRef<HTMLDivElement>(null)
  /** How often More was opened. What is in it comes in anew each time. */
  const [opened, setOpened] = useState(0)
  /** Where the thumb lies. It stays there while it fades out, and starts at the button pressed the next time. */
  const [thumb, setThumb] = useState({ at: 0, shown: false, turn: 0 })

  const at = open ? items.length : items.findIndex((item) => item.open)
  if (at !== (thumb.shown ? thumb.at : -1)) {
    setThumb(at < 0 ? { ...thumb, shown: false } : { at, shown: true, turn: thumb.shown ? thumb.turn : thumb.turn + 1 })
  }

  // From the whole menu to the way back from exploring, and from a bar to upright on a phone.
  useMorph(menu, items.map(({ id }) => id).join())

  useEffect(() => {
    if (!open) return
    const button = moreButton.current
    const box = moreBox.current
    const press = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) onOpen(false)
    }
    // Before anything else hears it, so that Escape closes this alone.
    const leave = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onOpen(false)
    }
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('keydown', leave, true)
    return () => {
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('keydown', leave, true)
      // What had the focus goes with the menu.
      if (document.activeElement === document.body || box?.contains(document.activeElement)) button?.focus({ preventScroll: true })
    }
  }, [open, onOpen])

  const itemClass = (index: number) => (index === at ? 'main-menu__item main-menu__item--current' : 'main-menu__item')

  return (
    <nav ref={menu} className={upright ? 'main-menu main-menu--upright' : 'main-menu'} aria-label="Map menu" data-testid="main-menu-content">
      <span
        key={thumb.turn}
        className={thumb.shown ? 'main-menu__thumb main-menu__thumb--shown' : 'main-menu__thumb'}
        style={{ '--at': thumb.at, '--count': items.length + 1 } as CSSProperties}
        aria-hidden="true"
      />
      {items.map(({ id, label, icon: Icon, open: isOpen, controls, testId, ref, onPick }, index) => (
        <button
          key={id}
          ref={ref}
          type="button"
          className={itemClass(index)}
          aria-expanded={isOpen}
          aria-controls={controls}
          data-testid={testId}
          onClick={() => {
            onOpen(false)
            onPick()
          }}
        >
          <Icon className="main-menu__icon" stroke={1.75} aria-hidden="true" />
          {label}
        </button>
      ))}
      <button
        ref={moreButton}
        type="button"
        className={itemClass(items.length)}
        aria-expanded={open}
        aria-controls="main-menu-more"
        data-testid="main-menu-more-button"
        onClick={() => {
          if (!open) setOpened((times) => times + 1)
          onOpen(!open)
        }}
      >
        <span className="main-menu__swap" aria-hidden="true">
          <IconDots className={open ? 'main-menu__icon main-menu__icon--away' : 'main-menu__icon'} stroke={1.75} />
          <IconX className={open ? 'main-menu__icon' : 'main-menu__icon main-menu__icon--away'} stroke={1.75} />
        </span>
        More
      </button>
      <div
        ref={moreBox}
        id="main-menu-more"
        className={open ? 'main-menu__more main-menu__more--open' : 'main-menu__more'}
        inert={!open}
        data-testid="main-menu-more-content"
      >
        <div key={opened}>{more(() => onOpen(false))}</div>
      </div>
    </nav>
  )
}
