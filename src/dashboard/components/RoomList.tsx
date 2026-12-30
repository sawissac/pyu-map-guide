import { IconPencil } from '@tabler/icons-react'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { deleteRoom, deleteRooms, saveRoom, type RoomDraft } from '../lib/api'
import { roomName, type Building, type Room } from '../lib/campus'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import { Count } from './Count'
import { Field } from './Field'
import { AddButton, PanelPart } from './Panel'
import { Picker } from './Picker'
import { RemoveButton } from './RemoveButton'
import './RoomList.css'
import { Row } from './Row'
import { SaveButton } from './SaveButton'

const NO_CODE = 'none'

const timesStay = (count: number) => `${some(count, 'activity time')} stay${count === 1 ? 's' : ''}, without a room.`

/** The rooms of a building by floor. A room may go by the code of another building. Each is saved on its own. */
export function RoomList({ tools, building }: { tools: Tools; building: Building }) {
  const { campus, remove, phaseOf } = tools
  const [floor, setFloor] = useState(1)
  /** The room being changed, or `new`. */
  const [editing, setEditing] = useState<string | null>(null)
  const top = Math.max(building.floors ?? 1, ...building.rooms.map((r) => r.floor))
  const here = Math.min(floor, top)
  const rooms = building.rooms.filter((r) => r.floor === here)
  const timesIn = (rooms: Room[]) => campus.activities.flatMap((a) => a.sessions).filter((s) => rooms.some((r) => r.id === s.room_id)).length
  /** Those already on their way out are not cleared twice. */
  const staying = building.rooms.filter((r) => phaseOf(r.id) !== 'going')
  const stayingHere = staying.filter((r) => r.floor === here)
  const timesHere = timesIn(stayingHere)
  const roomsIn = (gone: Room[]) => (gone.length === 1 ? 'the only room' : `all ${gone.length} rooms`)
  const clear = (gone: Room[]) => {
    setEditing(null)
    const ids = gone.map((r) => r.id)
    remove({ ids, name: gone.length === 1 ? roomName(gone[0], campus.codes) : some(gone.length, 'room'), commit: () => deleteRooms(ids) })
  }
  const codeOwner = (room: Room) => {
    const code = campus.codes.find((c) => c.id === room.code_id)
    return code && code.building_id !== building.id ? campus.buildings.find((b) => b.id === code.building_id) : undefined
  }

  return (
    <PanelPart title="Rooms" note={<Count value={building.rooms.length} />}>
      <div className="room-list__floors" role="group" aria-label="Floor">
        {Array.from({ length: top }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            className={n === here ? 'room-list__floor room-list__floor--selected' : 'room-list__floor'}
            aria-label={`Floor ${n}`}
            aria-pressed={n === here}
            data-testid={`room-list-floor-button-${n}`}
            onClick={() => {
              setFloor(n)
              setEditing(null)
            }}
          >
            {n}
          </button>
        ))}
      </div>

      {rooms.length === 0 ? (
        <p className="room-list__empty" data-testid="room-list-empty-message">
          No rooms on floor {here} yet.
        </p>
      ) : (
        <ul key={here} className="room-list__rows" data-testid="room-list-list">
          {rooms.map((room, i) => {
            const owner = codeOwner(room)
            const name = roomName(room, campus.codes)
            const used = timesIn([room])
            return (
              <Row key={room.id} phase={phaseOf(room.id)} follows={i > 0 && phaseOf(rooms[i - 1].id) !== null} className="room-list__row" style={{ '--turn': Math.min(i, 10) } as CSSProperties} data-testid={`room-list-row-${room.id}`}>
                {editing === room.id ? (
                  <RoomForm
                    tools={tools}
                    building={building}
                    room={room}
                    floor={here}
                    top={top}
                    onDone={(at) => {
                      setEditing(null)
                      setFloor(at)
                    }}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <div className="room-list__line">
                    <span className="room-list__text">
                      <span className="room-list__name">{name}</span>
                      <span className="room-list__note">{[room.purpose, owner && `Code of ${owner.name}`, used > 0 && some(used, 'activity time')].filter(Boolean).join(' · ')}</span>
                    </span>
                    <button type="button" className="room-list__edit" aria-label={`Change ${name}`} data-testid={`room-list-edit-button-${room.id}`} onClick={() => setEditing(room.id)}>
                      <IconPencil className="room-list__icon" stroke={1.9} aria-hidden="true" />
                    </button>
                    <RemoveButton
                      small
                      label={`Delete ${name}`}
                      question={used > 0 ? `Delete ${name}? ${timesStay(used)}` : null}
                      testId={`room-list-remove-${room.id}`}
                      onRemove={() => remove({ ids: [room.id], name, commit: () => deleteRoom(room.id) })}
                    />
                  </div>
                )}
              </Row>
            )
          })}
        </ul>
      )}

      {editing === 'new' && (
        <RoomForm
          key={`new-${here}-${building.rooms.length}`}
          tools={tools}
          building={building}
          room={null}
          floor={here}
          top={top}
          // Stays open, as rooms are mostly added one after another.
          onDone={setFloor}
          onCancel={() => setEditing(null)}
        />
      )}
      <AddButton label="Add a room" open={editing === 'new'} onPress={() => setEditing(editing === 'new' ? null : 'new')} testId="room-list-add-button" />
      {staying.length > 0 && (
        <div className="room-list__clear">
          {/* A building with one floor needs no more than the other button. */}
          {top > 1 && stayingHere.length > 0 && (
            <RemoveButton
              key={here}
              label={`Clear floor ${here}`}
              question={timesHere > 0 ? `Delete ${roomsIn(stayingHere)} on floor ${here}? ${timesStay(timesHere)}` : null}
              verb="Clear"
              testId="room-list-clear-floor"
              onRemove={() => clear(stayingHere)}
            />
          )}
          <RemoveButton
            label="Clear all rooms"
            question={[`Delete ${roomsIn(staying)} in ${building.name}?`, timesIn(staying) > 0 && timesStay(timesIn(staying))].filter(Boolean).join(' ')}
            verb="Clear"
            testId="room-list-clear-all"
            onRemove={() => clear(staying)}
          />
        </div>
      )}
    </PanelPart>
  )
}

type RoomFormProps = {
  tools: Tools
  building: Building
  room: Room | null
  floor: number
  top: number
  onDone: (floor: number) => void
  onCancel: () => void
}

function RoomForm({ tools, building, room, floor, top, onDone, onCancel }: RoomFormProps) {
  const { campus, reload, say } = tools
  const [draft, setDraft] = useState<RoomDraft>({
    id: room?.id ?? null,
    building_id: building.id,
    code_id: room ? room.code_id : (building.codes[0]?.id ?? null),
    floor,
    number: room?.number ?? '',
    purpose: room?.purpose ?? '',
  })
  const { state, problem, fault, run, fail, clear } = useSaving()
  const set = (change: Partial<RoomDraft>) => {
    clear()
    setDraft((d) => ({ ...d, ...change }))
  }
  const codes = [
    ...building.codes.map((c) => ({ id: c.id, label: c.code, note: undefined as string | undefined })),
    { id: NO_CODE, label: 'No code', note: undefined },
    ...campus.buildings.filter((b) => b.id !== building.id).flatMap((b) => b.codes.map((c) => ({ id: c.id, label: c.code, note: b.name }))),
  ]
  const name = `${campus.codes.find((c) => c.id === draft.code_id)?.code ?? ''}${draft.number.trim()}`

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (state !== 'idle') return
    const number = draft.number.trim()
    if (!number) return fail('Enter the room number.')
    const twin = campus.rooms.find((r) => r.id !== room?.id && r.number === number && r.code_id === draft.code_id && (draft.code_id !== null || r.building_id === building.id))
    if (twin) return fail(`${name} is already there${twin.building_id === building.id ? `, on floor ${twin.floor}` : ` in ${campus.buildings.find((b) => b.id === twin.building_id)?.name ?? 'another building'}`}.`)
    void run(async () => {
      await saveRoom(draft)
      await reload()
      say(`${name} is saved.`)
      onDone(draft.floor)
    })
  }

  return (
    <form className="room-list__form" noValidate onSubmit={submit} data-testid="room-list-form-content">
      <div className="room-list__pair">
        <Picker label="Code" search="Code or building" choices={codes} value={draft.code_id ?? NO_CODE} onPick={(id) => set({ code_id: id === NO_CODE ? null : id })} testId="room-list-code" />
        <Field label="Number" value={draft.number} onChange={(number) => set({ number })} autoFocus inputMode="text" autoComplete="off" placeholder={`${draft.floor}01`} data-testid="room-list-number-input" />
      </div>
      <div className="room-list__pair">
        <Picker label="Floor" choices={Array.from({ length: top }, (_, i) => ({ id: String(i + 1), label: String(i + 1) }))} value={String(draft.floor)} onPick={(n) => set({ floor: Number(n) })} testId="room-list-floor" />
        <Field label="What it is for" value={draft.purpose} onChange={(purpose) => set({ purpose })} autoComplete="off" data-testid="room-list-purpose-input" />
      </div>
      {problem && (
        <p key={fault} className="room-list__problem" role="alert" data-testid="room-list-error-message">
          {problem}
        </p>
      )}
      <div className="room-list__foot">
        <SaveButton state={state} words={[draft.number.trim() ? `Save ${name}` : 'Save room', 'Saving', 'Saved']} data-testid="room-list-submit-button" />
        {room && (
          <button type="button" className="room-list__cancel" data-testid="room-list-cancel-button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
