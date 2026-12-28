import { IconSearch } from '@tabler/icons-react'
import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import './FloorPlan.css'

type FloorPlanProps = {
  /** The names of the rooms on each floor, ground floor first. */
  floors: string[][]
  /** The building they are in, as said with an answer. */
  place: string
  /** The floor being looked at. */
  floor: number
  /** Asked for when the room searched for is on another floor. */
  onFloorChange: (floor: number) => void
}

/** A room name or what was typed for one, without spaces or capitals. */
const plain = (text: string) => text.replace(/\s+/g, '').toLowerCase()

/** The rooms of one floor. A room is found by typing its number, on whichever floor it is. */
export function FloorPlan({ floors, place, floor, onFloorChange }: FloorPlanProps) {
  const list = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  /** What the last search came to: the room and its floor, or no floor when there is no such room. */
  const [result, setResult] = useState<{ room: string; floor: number | null } | null>(null)

  const rooms = floors[floor] ?? []
  const found = result && result.floor === floor ? result.room : null
  const names = floors.flat()

  const find = (event: FormEvent) => {
    event.preventDefault()
    const wanted = plain(query)
    if (!wanted) return
    // The letters in front may be left off: 101 finds PC101.
    const is = (room: string) => plain(room) === wanted || plain(room).replace(/^[a-z]+/, '') === wanted
    // Numbers that repeat from floor to floor are taken to mean the floor in view.
    const on = rooms.some(is) ? floor : floors.findIndex((onThat) => onThat.some(is))
    if (on < 0) return setResult({ room: query.trim(), floor: null })
    const i = floors[on].findIndex(is)
    setResult({ room: floors[on][i], floor: on })
    onFloorChange(on)
    // Puts a phone's keyboard away, off the rooms.
    ;(document.activeElement as HTMLElement | null)?.blur()
    // Another floor's rooms are not there to scroll to until they have been drawn.
    requestAnimationFrame(() => list.current?.children[i]?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <div className="floor-plan">
      <form className="floor-plan__finder" role="search" onSubmit={find}>
        <input
          className="floor-plan__input"
          type="text"
          autoCapitalize="characters"
          enterKeyHint="search"
          autoComplete="off"
          aria-label="Room number"
          placeholder={`Room number, e.g. ${floors[0]?.[0] ?? '101'}`}
          value={query}
          data-testid="floor-plan-room-input"
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" className="floor-plan__button" data-testid="floor-plan-find-button">
          <IconSearch className="floor-plan__icon" stroke={2.25} aria-hidden="true" />
          Find
        </button>
      </form>

      {/* Stays on the page when empty, so that a screen reader hears what arrives in it. */}
      <div role="status" data-testid="floor-plan-result-message">
        {result && result.floor !== null && (
          <div key={result.room} className="floor-plan__result">
            <span className="floor-plan__badge">{result.room}</span>
            <p className="floor-plan__answer">
              <span className="floor-plan__headline">
                Room {result.room} is on floor {result.floor + 1}
              </span>
              <span className="floor-plan__place">{place}</span>
            </p>
          </div>
        )}
        {result && result.floor === null && (
          <div className="floor-plan__result floor-plan__result--missing">
            <p className="floor-plan__answer">
              <span className="floor-plan__headline">No room {result.room} here</span>
              <span className="floor-plan__place">
                Rooms run from {names[0]} to {names[names.length - 1]}.
              </span>
            </p>
          </div>
        )}
      </div>

      <section className="floor-plan__floor" aria-label={`Floor ${floor + 1}`}>
        <h3 className="floor-plan__title">
          Floor {floor + 1} · {rooms.length} rooms
        </h3>
        <ul ref={list} className="floor-plan__rooms" data-testid="floor-plan-room-list">
          {rooms.map((room, order) => (
            <li
              key={room}
              className={room === found ? 'floor-plan__room floor-plan__room--found' : 'floor-plan__room'}
              style={{ '--order': order } as CSSProperties}
              data-testid={`floor-plan-room-item-${room}`}
            >
              <span className="floor-plan__label">Room</span>
              <span className="floor-plan__number">{room}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
