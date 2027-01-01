import { useState } from 'react'
import { saveMajor } from '../lib/api'
import type { Major } from '../lib/campus'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import { Field } from './Field'
import { SmallForm } from './SmallForm'

type MajorFormProps = {
  tools: Tools
  /** Null for a new one. */
  major: Major | null
  onSaved: (id: string) => void
}

/** The code and name of a major. */
export function MajorForm({ tools, major, onSaved }: MajorFormProps) {
  const { campus, reload, say } = tools
  const [draft, setDraft] = useState({ code: major?.code ?? '', name: major?.name ?? '' })
  const { state, problem, fault, run, fail, clear } = useSaving()
  const set = (change: Partial<typeof draft>) => {
    clear()
    setDraft((d) => ({ ...d, ...change }))
  }
  const code = draft.code.trim().toUpperCase()

  const submit = () => {
    if (!code) return fail('Give the major a code.')
    if (campus.majors.some((m) => m.id !== major?.id && m.code === code)) return fail('Another major already has that code.')
    if (!draft.name.trim()) return fail('Give the major a name.')
    void run(async () => {
      const id = await saveMajor({ ...draft, id: major?.id ?? null })
      await reload()
      say(`${code} is ${major ? 'saved' : 'added'}.`)
      onSaved(id)
    })
  }

  return (
    <SmallForm state={state} problem={problem} fault={fault} verb={major ? 'Save major' : 'Add major'} onSubmit={submit} testId="major-form">
      <Field label="Major code" value={draft.code} onChange={(next) => set({ code: next })} placeholder="IT" autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} data-testid="major-form-code-input" />
      <Field label="Major name" value={draft.name} onChange={(name) => set({ name })} placeholder="Information Technology" autoComplete="off" data-testid="major-form-name-input" />
    </SmallForm>
  )
}
