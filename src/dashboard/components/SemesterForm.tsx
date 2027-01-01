import { useState } from 'react'
import { addSemester } from '../lib/api'
import { semesterName } from '../lib/campus'
import type { Tools } from '../lib/tools'
import { useSaving } from '../lib/useSaving'
import { Field } from './Field'
import { Picker } from './Picker'
import { SmallForm } from './SmallForm'

const NUMBERS = [1, 2, 3, 4]

/** Adds a semester of an academic year. It starts from the one after the newest. */
export function SemesterForm({ tools, onSaved }: { tools: Tools; onSaved: (id: string) => void }) {
  const { campus, reload, say } = tools
  const [draft, setDraft] = useState(() => {
    const newest = campus.semesters.at(0)
    if (!newest) return { year: String(new Date().getFullYear()), number: 1 }
    return newest.number === 1 ? { year: String(newest.year), number: 2 } : { year: String(newest.year + 1), number: 1 }
  })
  const { state, problem, fault, run, fail, clear } = useSaving()
  const set = (change: Partial<typeof draft>) => {
    clear()
    setDraft((d) => ({ ...d, ...change }))
  }

  const submit = () => {
    const semester = { year: Number(draft.year), number: draft.number }
    if (!/^\d{4}$/.test(draft.year.trim()) || semester.year < 1900 || semester.year > 2700) return fail('Enter the academic year with four digits, such as 2027.')
    if (campus.semesters.some((s) => s.year === semester.year && s.number === semester.number)) return fail('That semester is already there.')
    void run(async () => {
      // The first one is for students right away. After that an admin says when to go on to the next.
      const id = await addSemester({ ...semester, is_current: campus.semesters.length === 0 })
      await reload()
      say(`${semesterName(semester)} is added.`)
      onSaved(id)
    })
  }

  return (
    <SmallForm state={state} problem={problem} fault={fault} verb="Add semester" onSubmit={submit} testId="semester-form">
      <Field label="Academic year" value={draft.year} onChange={(year) => set({ year })} inputMode="numeric" maxLength={4} autoFocus autoComplete="off" data-testid="semester-form-year-input" />
      <Picker label="Semester" choices={NUMBERS.map((n) => ({ id: String(n), label: `Semester ${n}` }))} value={String(draft.number)} onPick={(n) => set({ number: Number(n) })} testId="semester-form-number" />
    </SmallForm>
  )
}
