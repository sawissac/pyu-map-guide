import { IconZzz } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import sleepers from '../chibi/asleep.webp'
import { HANDHELD } from '../lib/frameRate'
import { useAsleep } from '../lib/idle'
import './IdleScreen.css'

/** Comes up over everything while the page sleeps, and goes by itself when someone is back. */
export function IdleScreen() {
  const screen = useRef<HTMLDivElement>(null)
  const asleep = useAsleep()

  // A popover, as only that lies over an open dialog.
  useEffect(() => {
    screen.current?.togglePopover(asleep)
  }, [asleep])

  return (
    <div ref={screen} className="idle-screen" popover="manual" data-testid="idle-screen-content">
      <div className="idle-screen__nap">
        <img className="idle-screen__sleepers" src={sleepers} width={840} height={478} alt="" fetchPriority="low" />
        <div className="idle-screen__card" role="status">
          <IconZzz className="idle-screen__sign" stroke={1.75} aria-hidden="true" />
          <p className="idle-screen__title">The map is taking a break</p>
          <p className="idle-screen__text" data-testid="idle-screen-message">
            {HANDHELD ? 'Touch the screen to carry on.' : 'Move the mouse to carry on.'}
          </p>
        </div>
      </div>
    </div>
  )
}
