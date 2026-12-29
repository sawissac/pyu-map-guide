import type { ComponentProps } from 'react'
import { Confetti } from '../../components/Confetti'
import type { SaveState } from '../lib/useSaving'
import './SaveButton.css'

type SaveButtonProps = Omit<ComponentProps<'button'>, 'children' | 'className'> & {
  state: SaveState
  /** What it does, while it is doing it, and once it has. */
  words: [idle: string, busy: string, done: string]
  /** Something new was made, which gets a burst. */
  festive?: boolean
}

/** The main button of a form. Its words change with what is going on, and a tick is drawn once it is done. */
export function SaveButton({ state, words, festive = false, disabled, ...props }: SaveButtonProps) {
  const at = { idle: 0, busy: 1, done: 2 }[state]
  return (
    <button type="submit" {...props} className={`save-button save-button--${state}`} disabled={disabled && state === 'idle'} aria-disabled={state !== 'idle'}>
      {words.map((word, i) => (
        <span key={word} className={i === at ? 'save-button__words save-button__words--shown' : 'save-button__words'} aria-hidden={i !== at}>
          {i === 2 && (
            <svg className="save-button__tick" viewBox="0 0 24 24" aria-hidden="true">
              <path className="save-button__line" d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
            </svg>
          )}
          <span className={i === 1 && state === 'busy' ? 'save-button__text save-button__text--shimmering' : 'save-button__text'}>{word}</span>
        </span>
      ))}
      {festive && state === 'done' && <Confetti />}
    </button>
  )
}
