import { IconDownload, IconFileSpreadsheet } from '@tabler/icons-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { importRooms } from '../lib/api'
import { EXAMPLE, planRooms, readRooms, textOf, type RoomChange, type RoomLine } from '../lib/roomsCsv'
import { some } from '../lib/some'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import { Panel, PanelPart } from './Panel'
import './RoomImport.css'
import { SaveButton } from './SaveButton'

/** How many lines of each kind are listed. The numbers beside them count them all. */
const SHOWN = 60

/** What is different about a room that is there already. */
const changeOf = ({ row, was }: RoomChange) =>
  [was && was.floor !== row.floor ? `Floor ${was.floor} → ${row.floor}` : `Floor ${row.floor}`, was && was.purpose !== row.purpose ? `${was.purpose ?? 'No description'} → ${row.purpose}` : row.purpose].filter(Boolean).join(' · ')

/** Adds rooms from a CSV file, or updates them. Shows what will change before anything is saved. */
export function RoomImport({ tools, onBack }: { tools: Tools; onBack: () => void }) {
  const { campus, reload, say } = tools
  const [file, setFile] = useState<{ name: string; lines: RoomLine[] } | null>(null)
  const [over, setOver] = useState(false)
  /** Goes up with every file, so that a slow one cannot replace one chosen after it. */
  const turn = useRef(0)
  const { state, problem, fault, run, fail, clear } = useSaving()
  const plan = useMemo(() => (file ? planRooms(campus, file.lines) : null), [campus, file])
  const rooms = plan ? plan.added.length + plan.updated.length : 0
  const hasWork = plan !== null && rooms + plan.taller.length > 0

  const choose = async (chosen: File | undefined) => {
    if (!chosen || state === 'busy') return
    const mine = ++turn.current
    clear()
    setFile(null)
    try {
      const lines = readRooms(textOf(await chosen.arrayBuffer()))
      if (mine === turn.current) setFile({ name: chosen.name, lines })
    } catch (error) {
      if (mine === turn.current) fail(error instanceof Error ? error.message : 'This file cannot be read.')
    }
  }
  const download = () => {
    // The mark at the start tells Excel that Thai is in it as it should be.
    const url = URL.createObjectURL(new Blob(['\uFEFF', EXAMPLE], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'rooms-example.csv'
    link.click()
    URL.revokeObjectURL(url)
  }
  const go = () => {
    if (!plan || !hasWork || state !== 'idle') return
    const { added, updated, taller } = plan
    void run(async () => {
      await importRooms([...added, ...updated].map((c) => c.row), taller.map(({ building, floors }) => ({ id: building.id, floors })))
      await reload()
      say([added.length > 0 && `${some(added.length, 'room')} added.`, updated.length > 0 && `${some(updated.length, 'room')} updated.`, rooms === 0 && 'The floors are updated.'].filter(Boolean).join(' '))
      onBack()
    })
  }

  return (
    <Panel
      title="Import rooms"
      note="Rooms and floors from a CSV file, for any building code."
      onBack={onBack}
      backFocused
      testId="room-import"
      foot={
        plan && (
          <>
            <p className="room-import__state" role="status" data-testid="room-import-status-message">
              {problem ? (
                <span key={fault} className="room-import__problem">
                  {problem}
                </span>
              ) : hasWork ? (
                'Nothing is saved yet'
              ) : (
                'Nothing to change'
              )}
            </p>
            <SaveButton type="button" state={state} words={[rooms > 0 ? `Import ${some(rooms, 'room')}` : hasWork ? 'Update floors' : 'Import', 'Importing', 'Imported']} disabled={!hasWork} data-testid="room-import-submit-button" onClick={go} />
          </>
        )
      }
    >
      <div className="room-import">
        <label
          className={over ? 'room-import__drop room-import__drop--over' : 'room-import__drop'}
          onDragOver={(event) => {
            event.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault()
            setOver(false)
            void choose(event.dataTransfer.files[0])
          }}
        >
          <input
            type="file"
            accept=".csv,text/csv"
            className="room-import__input"
            data-testid="room-import-file-input"
            onChange={(event) => {
              void choose(event.target.files?.[0])
              // Lets the same file be chosen again once it was corrected.
              event.target.value = ''
            }}
          />
          <IconFileSpreadsheet className="room-import__sign" stroke={1.6} aria-hidden="true" />
          <span className="room-import__name">{file?.name ?? 'Choose a CSV file'}</span>
          <span className="room-import__note">{file ? 'Press to choose another one' : 'Or drop it here'}</span>
        </label>
        {problem && !plan && (
          <p key={fault} className="room-import__problem" role="alert" data-testid="room-import-error-message">
            {problem}
          </p>
        )}

        {plan ? (
          <>
            <p className="room-import__sum" role="status" data-testid="room-import-summary-message">
              {[
                `${plan.added.length} new, ${plan.updated.length} to update, ${plan.same} already the same.`,
                plan.repeated > 0 && `${some(plan.repeated, 'line')} left out, as a later one is about the same room.`,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
            {plan.faults.length > 0 && (
              <Lines title="Cannot be used" count={plan.faults.length} testId="room-import-fault-list" hint="These lines are left out. Correct them in the file and choose it again.">
                {plan.faults.slice(0, SHOWN).map(({ line, text }) => (
                  <li key={line} className="room-import__row">
                    <span className="room-import__room">Line {line}</span>
                    <span className="room-import__what room-import__what--problem">{text}</span>
                  </li>
                ))}
              </Lines>
            )}
            {(['updated', 'added'] as const).map(
              (kind) =>
                plan[kind].length > 0 && (
                  <Lines key={kind} title={kind === 'added' ? 'New' : 'To update'} count={plan[kind].length} testId={`room-import-${kind}-list`}>
                    {plan[kind].slice(0, SHOWN).map((change) => (
                      <li key={change.name} className="room-import__row">
                        <span className="room-import__room">{change.name}</span>
                        <span className="room-import__what">{changeOf(change)}</span>
                      </li>
                    ))}
                  </Lines>
                ),
            )}
            {plan.taller.length > 0 && (
              <Lines title="More floors" count={plan.taller.length} testId="room-import-floor-list">
                {plan.taller.slice(0, SHOWN).map(({ building, floors }) => (
                  <li key={building.id} className="room-import__row">
                    <span className="room-import__room">{building.codes[0]?.code}</span>
                    <span className="room-import__what">
                      {building.name} · {building.floors ? `${building.floors} → ${floors} floors` : some(floors, 'floor')}
                    </span>
                  </li>
                ))}
              </Lines>
            )}
          </>
        ) : (
          <PanelPart title="How the file looks">
            <pre className="room-import__example">{EXAMPLE.trim()}</pre>
            <p className="room-import__note">A room that is there already gets the floor and description from the file. An empty description leaves the one it has. Rooms that are not in the file stay as they are.</p>
            <button type="button" className="room-import__link" data-testid="room-import-example-button" onClick={download}>
              <IconDownload className="room-import__icon" stroke={1.9} aria-hidden="true" />
              Download this example
            </button>
          </PanelPart>
        )}
      </div>
    </Panel>
  )
}

/** A part of what the file does, with how many there are in all. */
function Lines({ title, count, hint, testId, children }: { title: string; count: number; hint?: string; testId: string; children: ReactNode }) {
  return (
    <PanelPart title={title} note={count}>
      {hint && <p className="room-import__note">{hint}</p>}
      <ul className="room-import__rows" data-testid={testId}>
        {children}
      </ul>
      {count > SHOWN && <p className="room-import__note">And {count - SHOWN} more.</p>}
    </PanelPart>
  )
}
