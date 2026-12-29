import { IconSearch } from '@tabler/icons-react'
import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import './FloorPlan.css'

type FloorPlanProps = {
  /** The names of the rooms on each floor, ground floor first. */
  floors: string[][]
  /** What rooms are for, by name. */
  uses?: Record<string, string>
  /** The floor being looked at. */
  floor: number
  /** A room on that floor that was already searched for. */
  wanted?: string
  /** Asked for when the room searched for is on another floor. */
  onFloorChange: (floor: number) => void
}

/** A room name or what was typed for one, without spaces, apostrophes or capitals. */
const plain = (text: string) => text.replace(/[\s'’]+/g, '').toLowerCase()

/** Puts room names in a sentence: A, B and C. */
const LISTED = new Intl.ListFormat('en')

/** The rooms of one floor. A room is found by typing its number or what it is for, on whichever floor it is. */
export function FloorPlan({ floors, uses = {}, floor, wanted: first, onFloorChange }: FloorPlanProps) {
  const list = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  /** What the last search came to: the rooms that fit and their floor, or no floor when there are none. */
  const [result, setResult] = useState<{ wanted: string; rooms: string[]; floor: number | null } | null>(
    first && floors[floor]?.includes(first) ? { wanted: first, rooms: [first], floor } : null,
  )

  const rooms = floors[floor] ?? []
  const found = result?.floor === floor ? result.rooms : []

  const find = (event: FormEvent) => {
    event.preventDefault()
    const wanted = plain(query)
    if (!wanted) return
    // The letters in front of a number may be left off: 101 finds PC101, and any other 101 in a building with two codes.
    const byNumber = (room: string) => plain(room) === wanted || plain(room).replace(/^[a-z]+/, '') === wanted
    // Part of a name will do, once there is enough of it to mean something.
    const byName = (room: string) => wanted.length > 2 && plain(uses[room] ?? '').includes(wanted)
    const is = floors.flat().some(byNumber) ? byNumber : byName
    // Where it fits on more than one floor, the floor in view wins.
    const on = rooms.some(is) ? floor : floors.findIndex((onThat) => onThat.some(is))
    if (on < 0) return setResult({ wanted: query.trim(), rooms: [], floor: null })
    const i = floors[on].findIndex(is)
    setResult({ wanted: query.trim(), rooms: floors[on].filter(is), floor: on })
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
          aria-label="Room number or name"
          placeholder="Room number or name"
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
      <p
        className={result?.floor === null ? 'floor-plan__result floor-plan__result--missing' : 'floor-plan__result'}
        role="status"
        data-testid="floor-plan-result-message"
      >
        {result && (result.floor === null
          ? `Nothing found for “${result.wanted}”.`
          : `${LISTED.format(result.rooms)} ${result.rooms.length > 1 ? 'are' : 'is'} on floor ${result.floor + 1}.`)}
      </p>

      <section className="floor-plan__floor" aria-label={`Floor ${floor + 1}`}>
        <h3 className="floor-plan__title">
          Floor {floor + 1} · {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}
        </h3>
        <ul ref={list} className="floor-plan__rooms" data-testid="floor-plan-room-list">
          {rooms.map((room, order) => (
            <li
              key={room}
              className={found.includes(room) ? 'floor-plan__room floor-plan__room--found' : 'floor-plan__room'}
              style={{ '--order': order } as CSSProperties}
              data-testid={`floor-plan-room-item-${room}`}
            >
              <span className="floor-plan__number">{room}</span>
              <span className={uses[room] ? 'floor-plan__use' : 'floor-plan__use floor-plan__use--unnamed'}>{uses[room] ?? 'Room'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
