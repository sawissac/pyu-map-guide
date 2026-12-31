import type { ReactNode } from 'react'
import { useMapMoving } from '../lib/mapMotion'

type TuckProps = {
  className: string
  /** Added while it is out of the way. */
  tuckedClass: string
  /** Stays as it is while the map moves, such as when something in it is open. */
  stays?: boolean
  /** Out of the way for good, and not just while the map moves. */
  away?: boolean
  children: ReactNode
}

/** Holds controls that make way while the map moves. Only this renders again then, and not the whole app. */
export function Tuck({ className, tuckedClass, stays = false, away = false, children }: TuckProps) {
  const moving = useMapMoving()
  return <div className={away || (moving && !stays) ? `${className} ${tuckedClass}` : className}>{children}</div>
}
