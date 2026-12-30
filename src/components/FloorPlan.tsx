import { IconSearch, IconX } from '@tabler/icons-react'
import { useRef, useState, type Ref } from 'react'
import './FloorPlan.css'

type FloorPlanProps = {
  /** The names of the rooms on each floor, ground floor first. */
  floors: string[][]
  /** What rooms are for, by name. */
  uses?: Record<string, string>
  /** A room that was already searched for. It is marked. */
  wanted?: string
  /** Gets hold of that room, to bring it into view. */
  wantedRef: Ref<HTMLLIElement>
}

/** A room name or what was typed for one, without spaces, apostrophes or capitals. */
const plain = (text: string) => text.replace(/[\s'’]+/g, '').toLowerCase()

/** The most letters in a room name that fit a tile of the usual width. */
const SHORT_NAME = 6

/** The rooms of a building, floor under floor. Typing a number, or what a room is for, leaves only the rooms that fit. */
export function FloorPlan({ floors, uses = {}, wanted, wantedRef }: FloorPlanProps) {
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')

  const words = plain(query)
  const fits = (room: string) => plain(room).includes(words) || plain(uses[room] ?? '').includes(words)
  const listed = floors
    .map((rooms, i) => ({ number: i + 1, rooms: words ? rooms.filter(fits) : rooms }))
    // A floor nothing is known of yet still says so, but not among what a search came to.
    .filter(({ rooms }) => !words || rooms.length > 0)
  const count = listed.reduce((sum, { rooms }) => sum + rooms.length, 0)

  const clear = () => {
    setQuery('')
    search.current?.focus({ preventScroll: true })
  }

  return (
    <div className="floor-plan">
      <div className="floor-plan__finder">
        <IconSearch className="floor-plan__icon" stroke={2} aria-hidden="true" />
        <input
          ref={search}
          className="floor-plan__input"
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          aria-label="Find a room by number or name"
          placeholder="Find a room"
          value={query}
          data-testid="floor-plan-room-input"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Puts a phone's keyboard away, off the rooms.
            if (event.key === 'Enter') event.currentTarget.blur()
            // The first press of Escape clears the words, the next leaves the building.
            if (event.key === 'Escape' && query) {
              event.stopPropagation()
              setQuery('')
            }
          }}
        />
        {query && (
          <button type="button" className="floor-plan__erase" aria-label="Clear search" data-testid="floor-plan-erase-button" onClick={clear}>
            <IconX className="floor-plan__erase-icon" stroke={2} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Stays on the page when empty, so that a screen reader hears what arrives in it. */}
      <p className="floor-plan__result" role="status" data-testid="floor-plan-result-message">
        {words && (count === 0 ? `No room matches “${query.trim()}”.` : `${count} ${count === 1 ? 'room' : 'rooms'} found`)}
      </p>

      <div className="floor-plan__floors" data-testid="floor-plan-room-list">
        {listed.map(({ number, rooms }) => (
          <section key={number} className="floor-plan__floor" aria-labelledby={`floor-plan-floor-${number}`}>
            <h3 id={`floor-plan-floor-${number}`} className="floor-plan__title">
              Floor {number}
            </h3>
            {rooms.length > 0 ? (
              <ul className="floor-plan__rooms">
                {rooms.map((room) => (
                  <li
                    key={room}
                    ref={room === wanted ? wantedRef : undefined}
                    className={[
                      'floor-plan__room',
                      (uses[room] || room.length > SHORT_NAME) && 'floor-plan__room--described',
                      room === wanted && 'floor-plan__room--found',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    data-testid={`floor-plan-room-item-${room}`}
                  >
                    <span className="floor-plan__number">{room}</span>
                    {uses[room] && <span className="floor-plan__use">{uses[room]}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="floor-plan__empty">Rooms are not added yet.</p>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
