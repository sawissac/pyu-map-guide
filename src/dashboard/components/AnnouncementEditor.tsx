import { useEffect, useState, type FormEvent } from 'react'
import { deleteAnnouncement, saveAnnouncement } from '../lib/api'
import type { Announcement } from '../lib/campus'
import { today } from '../lib/times'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import './AnnouncementEditor.css'
import { Area, Field } from './Field'
import { Panel } from './Panel'
import { RemoveButton } from './RemoveButton'
import { SaveButton } from './SaveButton'
import { Tick } from './Tick'

type Draft = Pick<Announcement, 'title' | 'message' | 'ends_on' | 'is_active'>

const draftOf = ({ title, message, ends_on, is_active }: Announcement): Draft => ({ title, message, ends_on, is_active })

type AnnouncementEditorProps = {
  tools: Tools
  /** Null for a new one. */
  announcement: Announcement | null
  /** Left out where there is nothing to go back to. */
  onBack?: () => void
  /** After it was deleted. */
  onGone: () => void
  onSaved: (id: string) => void
}

/** An announcement: what it says, how long it stays, and whether it is on the map. */
export function AnnouncementEditor({ tools, announcement, onBack, onGone, onSaved }: AnnouncementEditorProps) {
  const { loading, reload, onDirty, say, remove } = tools
  const [first, setFirst] = useState<Draft>(() => (announcement ? draftOf(announcement) : { title: '', message: '', ends_on: null, is_active: true }))
  const [draft, setDraft] = useState(first)
  const { state, problem, fault, run, fail, clear } = useSaving()

  const dirty = JSON.stringify(draft) !== JSON.stringify(first)
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  const set = (change: Partial<Draft>) => {
    clear()
    setDraft((d) => ({ ...d, ...change }))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (state !== 'idle') return
    if (!draft.title.trim()) return fail('Give the announcement a title.')
    if (draft.ends_on && draft.ends_on < today() && draft.ends_on !== first.ends_on) return fail('That last day is over already.')
    void run(async () => {
      const id = await saveAnnouncement({ ...draft, id: announcement?.id ?? null })
      const saved = (await reload()).announcements.find((a) => a.id === id)
      if (!saved) throw new Error('It is saved, but somebody has deleted it since.')
      setFirst(draftOf(saved))
      setDraft(draftOf(saved))
      onSaved(id)
      const over = saved.ends_on !== null && saved.ends_on < today()
      say(saved.is_active && !over ? `“${saved.title}” is on the map.` : `“${saved.title}” is saved. It is not on the map.`)
    })
  }

  const missing = !draft.title.trim()
  return (
    <Panel
      title={announcement ? 'Announcement' : 'New announcement'}
      note="Everybody who opens the map sees it."
      onBack={onBack}
      backLabel={announcement ? 'Close the announcement' : undefined}
      testId="announcement-editor"
      foot={
        <>
          <p key={fault} className={problem ? 'announcement-editor__state announcement-editor__state--wrong' : 'announcement-editor__state'} role="status" data-testid="announcement-editor-state-message">
            {problem ?? (dirty ? 'Not saved yet' : announcement ? 'Everything is saved' : 'Nothing to save yet')}
          </p>
          <SaveButton form="announcement-editor-form" state={state} words={[announcement ? 'Save' : 'Announce', 'Saving', 'Saved']} festive={!first.title} disabled={!dirty || loading} data-testid="announcement-editor-submit-button" />
        </>
      }
    >
      <form id="announcement-editor-form" className="announcement-editor" noValidate onSubmit={submit}>
        <Field label="Title" value={draft.title} onChange={(title) => set({ title })} clearable maxLength={120} placeholder="Library closes early on Friday" autoComplete="off" problem={missing ? problem : null} fault={fault} data-testid="announcement-editor-title-input" />
        <Area label="Message" value={draft.message} onChange={(message) => set({ message })} rows={6} maxLength={2000} data-testid="announcement-editor-message-input" />
        <Field label="Last day" type="date" value={draft.ends_on ?? ''} onChange={(day) => set({ ends_on: day || null })} clearable hint="It leaves the map after this day. Without one it stays." problem={missing ? null : problem} fault={fault} data-testid="announcement-editor-end-input" />
        <Tick label="Show on the map" checked={draft.is_active} onChange={(is_active) => set({ is_active })} data-testid="announcement-editor-shown-input" />
      </form>
      {announcement && (
        <RemoveButton
          label="Delete announcement"
          question={null}
          testId="announcement-editor-remove"
          onRemove={() => {
            onDirty(false)
            onGone()
            remove({ ids: [announcement.id], name: `“${announcement.title}”`, commit: () => deleteAnnouncement(announcement.id) })
          }}
        />
      )}
    </Panel>
  )
}
