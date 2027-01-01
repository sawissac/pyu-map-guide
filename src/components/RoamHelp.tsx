import { useEffect, useRef } from 'react'
import { character, type Rider } from '../lib/character'
import { RIDERS } from '../lib/riders'
import { PillGroup } from './PillGroup'
import { sinkAway } from '../lib/motion'
import './RoamHelp.css'

type Help = { keys: [string[], string][]; touch: [string, string][] }

/** On foot it is the same for everybody. */
const FOOT_HELP: Help = {
  keys: [
    [['W', '↑'], 'Run forward'],
    [['S', '↓'], 'Run towards you'],
    [['A', 'D', '←', '→'], 'Run to a side'],
    [['Shift'], 'Hold to go faster'],
    [['Space'], 'Jump'],
    [['E'], 'Sit on a bench or by the water'],
    [['F'], 'Fish at a pond, lake or stream'],
    [['Drag', 'Two fingers'], 'Look at them from any side'],
    [['Wheel', 'Pinch'], 'Nearer or further'],
    [['Esc'], 'Leave'],
  ],
  touch: [
    ['Joystick', 'Walk and run any way'],
    ['Arrow button', 'Jump'],
    ['Bolt button', 'Hold to go faster'],
    ['Sit, Fish', 'Show up at a bench or by the water'],
    ['Drag', 'Look at them from any side'],
    ['Pinch', 'Nearer or further'],
  ],
}

/** What does what, by keyboard and by touch: the thing to press, and what it does. */
const HELP: Record<Rider, Help> = {
  ball: {
    keys: [
      [['W', '↑'], 'Roll forward'],
      [['S', '↓'], 'Roll back'],
      [['A', 'D', '←', '→'], 'Turn'],
      [['Shift'], 'Hold to go faster'],
      [['Space'], 'Jump'],
      [['Drag', 'Two fingers'], 'Look around'],
      [['Wheel', 'Pinch'], 'Nearer or further'],
      [['Esc'], 'Leave'],
    ],
    touch: [
      ['Joystick', 'Roll and turn'],
      ['Arrow button', 'Jump'],
      ['Bolt button', 'Hold to go faster'],
      ['Drag', 'Look around'],
      ['Pinch', 'Nearer or further'],
    ],
  },
  bird: {
    keys: [
      [['W', '↑'], 'Fly forward'],
      [['A', 'D', '←', '→'], 'Turn'],
      [['Space'], 'Hold to fly up, let go to glide down'],
      [['Shift'], 'Hold to go faster'],
      [['Drag', 'Two fingers'], 'Look around'],
      [['Wheel', 'Pinch'], 'Nearer or further'],
      [['Esc'], 'Leave'],
    ],
    touch: [
      ['Joystick', 'Fly and turn'],
      ['Arrow button', 'Hold to fly up, let go to glide down'],
      ['Bolt button', 'Hold to go faster'],
      ['Drag', 'Look around'],
      ['Pinch', 'Nearer or further'],
    ],
  },
  boy: FOOT_HELP,
  girl: FOOT_HELP,
}

/** The same for the map, before anyone sets out. */
const MAP_HELP: Help = {
  keys: [
    [['Drag'], 'Move or turn the map, as picked under More'],
    [['Right drag'], 'The other of the two'],
    [['Two fingers'], 'Move the map, on a trackpad'],
    [['Shift + two fingers'], 'Turn and tip the map'],
    [['Wheel', 'Pinch'], 'Nearer or further'],
    [['W', 'A', 'S', 'D'], 'Slide the map, as the arrows do'],
    [['Click'], 'Look closer at a building'],
  ],
  touch: [
    ['Drag', 'Move or turn the map, as picked under More'],
    ['Two fingers', 'Nearer, further and turn'],
    ['Tap', 'Look closer at a building'],
    ['More', 'Explore as a person, ball or bird, settings'],
  ],
}

/** The flat map stays north up, so nothing turns it. */
const FLAT_HELP: Help = {
  keys: [
    [['Drag'], 'Move the map'],
    [['Two fingers'], 'Move the map, on a trackpad'],
    [['Wheel', 'Pinch'], 'Nearer or further'],
    [['W', 'A', 'S', 'D'], 'Slide the map, as the arrows do'],
    [['Click'], 'Look closer at a building'],
  ],
  touch: [
    ['Drag', 'Move the map'],
    ['Pinch', 'Nearer or further'],
    ['Tap', 'Look closer at a building'],
    ['More', 'Explore as a person, ball or bird, settings'],
  ],
}

type RoamHelpProps = {
  /** Whether someone is out exploring. If not, it is about the map. */
  roaming: boolean
  /** Whether that map is the flat one. */
  flat: boolean
  rider: Rider
  onRider: (rider: Rider) => void
  onClose: () => void
}

/** How to move about, and who as when exploring. The character holds still while it is open. */
export function RoamHelp({ roaming, flat, rider, onRider, onClose }: RoamHelpProps) {
  const help = roaming ? HELP[rider] : flat ? FLAT_HELP : MAP_HELP
  const dialog = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  const start = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
    // Or the dialog would start on its first button, the picker.
    start.current?.focus()
    character.paused = true
    return () => {
      character.paused = false
    }
  }, [])

  const close = async () => {
    if (closing.current) return
    closing.current = true
    await sinkAway(dialog.current)
    dialog.current?.close()
    // Or focus would go back to the button that leaves, and Enter would press it.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="roam-help"
      aria-labelledby="roam-help-title"
      data-testid="roam-help-dialog"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // Closes this, and does not also leave.
        event.preventDefault()
        event.stopPropagation()
        void close()
      }}
    >
      <h2 id="roam-help-title" className="roam-help__title">
        {roaming ? 'How to move' : 'How to use the map'}
      </h2>
      {roaming && (
        <div className="roam-help__riders">
          <PillGroup label="Explore as" options={RIDERS} activeId={rider} onPick={onRider} testId="roam-help-rider" />
        </div>
      )}
      <dl className="roam-help__list roam-help__list--keys">
        {help.keys.map(([keys, what]) => (
          <div key={what} className="roam-help__row">
            <dt className="roam-help__keys">
              {keys.map((key) => (
                <kbd key={key} className="roam-help__key">
                  {key}
                </kbd>
              ))}
            </dt>
            <dd className="roam-help__what">{what}</dd>
          </div>
        ))}
      </dl>
      <dl className="roam-help__list roam-help__list--touch">
        {help.touch.map(([control, what]) => (
          <div key={control} className="roam-help__row">
            <dt className="roam-help__keys">
              <kbd className="roam-help__key">{control}</kbd>
            </dt>
            <dd className="roam-help__what">{what}</dd>
          </div>
        ))}
      </dl>
      <button ref={start} type="button" className="roam-help__start" data-testid="roam-help-start-button" onClick={() => void close()}>
        {roaming ? 'Start exploring' : 'Got it'}
      </button>
    </dialog>
  )
}
