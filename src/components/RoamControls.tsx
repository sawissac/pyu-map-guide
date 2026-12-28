import { IconArrowBigUp, IconBolt } from '@tabler/icons-react'
import { useEffect, useRef, type PointerEvent } from 'react'
import { character, type Rider } from '../lib/character'
import { PillGroup } from './PillGroup'
import { RIDERS } from '../lib/riders'
import './RoamControls.css'

/** How far the knob travels from the middle, in pixels. */
const TRAVEL = 34

type RoamControlsProps = {
  rider: Rider
  onRider: (rider: Rider) => void
}

/** Who to explore as, and on a touch screen a joystick and buttons to do it with. */
export function RoamControls({ rider, onRider }: RoamControlsProps) {
  const knob = useRef<HTMLSpanElement>(null)
  const held = useRef<number | null>(null)

  const push = (right: number, ahead: number) => {
    character.stick.right = right
    character.stick.ahead = ahead
    if (knob.current) knob.current.style.transform = `translate(${right * TRAVEL}px, ${-ahead * TRAVEL}px)`
  }

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (held.current !== event.pointerId) return
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left - box.width / 2) / TRAVEL
    const y = (box.top + box.height / 2 - event.clientY) / TRAVEL
    const long = Math.max(1, Math.hypot(x, y))
    push(x / long, y / long)
  }

  const letGo = (event: PointerEvent) => {
    if (held.current !== event.pointerId) return
    held.current = null
    push(0, 0)
  }

  const boost = (on: boolean) => {
    character.boost.button = on
  }

  useEffect(
    () => () => {
      Object.assign(character.stick, { right: 0, ahead: 0 })
      character.boost.button = false
      character.climb.button = false
    },
    [],
  )

  return (
    <div className="roam-controls" data-testid="roam-controls-content">
      <div className="roam-controls__bar">
        <PillGroup label="Explore as" options={RIDERS} activeId={rider} onPick={onRider} testId="roam-controls-rider" />
      </div>
      <div className="roam-controls__hands">
        <div
          className="roam-controls__stick"
          aria-label="Joystick: drag to move"
          role="application"
          data-testid="roam-controls-stick-input"
          onPointerDown={(event) => {
            held.current = event.pointerId
            event.currentTarget.setPointerCapture(event.pointerId)
            drag(event)
          }}
          onPointerMove={drag}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onLostPointerCapture={letGo}
        >
          <span ref={knob} className="roam-controls__knob" />
        </div>
        <div className="roam-controls__pad">
          <button
            type="button"
            className="roam-controls__button"
            aria-label={rider === 'bird' ? 'Hold to fly up' : 'Jump'}
            data-testid="roam-controls-jump-button"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              character.jump = true
              character.climb.button = true
            }}
            onPointerUp={() => (character.climb.button = false)}
            onPointerCancel={() => (character.climb.button = false)}
            onLostPointerCapture={() => (character.climb.button = false)}
            onContextMenu={(event) => event.preventDefault()}
          >
            <IconArrowBigUp aria-hidden />
          </button>
          <button
            type="button"
            className="roam-controls__button"
            aria-label="Hold to go faster"
            data-testid="roam-controls-boost-button"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              boost(true)
            }}
            onPointerUp={() => boost(false)}
            onPointerCancel={() => boost(false)}
            onLostPointerCapture={() => boost(false)}
            onContextMenu={(event) => event.preventDefault()}
          >
            <IconBolt aria-hidden />
          </button>
        </div>
      </div>
    </div>
  )
}
