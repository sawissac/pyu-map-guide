import { IconHeart, IconHeartFilled } from '@tabler/icons-react'
import { useState } from 'react'
import { Confetti } from '../../components/Confetti'
import './KeepButton.css'

/** Heart that keeps a building at the top of the list. It beats when it is turned on. */
export function KeepButton({ kept, onToggle }: { kept: boolean; onToggle: () => void }) {
  /** Only when it is pressed, not when a building that is kept already is opened. */
  const [pressed, setPressed] = useState(false)
  const Icon = kept ? IconHeartFilled : IconHeart
  return (
    <button
      type="button"
      className={['keep-button', kept && 'keep-button--on', kept && pressed && 'keep-button--beating'].filter(Boolean).join(' ')}
      aria-label="Keep at the top of the list"
      aria-pressed={kept}
      data-testid="keep-button-button"
      onClick={() => {
        setPressed(true)
        onToggle()
      }}
    >
      <Icon key={String(kept)} className="keep-button__icon" stroke={1.9} aria-hidden="true" />
      {kept && pressed && <Confetti />}
    </button>
  )
}
