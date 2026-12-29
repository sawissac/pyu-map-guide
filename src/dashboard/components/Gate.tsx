import type { ReactNode } from 'react'
import { useTheme } from '../../lib/theme'
import day from '../pictures/campus-day.webp'
import night from '../pictures/campus-night.webp'
import './Gate.css'

type GateProps = {
  /** Leaves the picture out, for a moment that is over before it would have loaded. */
  plain?: boolean
  children: ReactNode
}

/** What stands before the dashboard: a screenshot of the map, and a panel where the dashboard's own will open. */
export function Gate({ plain = false, children }: GateProps) {
  const theme = useTheme()
  return (
    <main className={plain ? 'gate gate--brief' : 'gate'}>
      {!plain && <img key={theme} className="gate__picture" src={theme === 'dark' ? night : day} alt="" />}
      <div className="gate__panel">
        <div className="gate__content">{children}</div>
      </div>
    </main>
  )
}
