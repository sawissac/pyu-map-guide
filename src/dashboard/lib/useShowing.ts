import { useState } from 'react'
import { showToStudents, type Showable } from './api'
import { settle } from './heldDelete'
import type { Tools } from './tools'

type Row = { id: string; is_active: boolean }

export type Showing = {
  /** Whether students see it, or will once it is saved. */
  isOn: (row: Row) => boolean
  /** While it is being saved. It cannot be opened then, as its form would start from what it was before. */
  isBusy: (row: Row) => boolean
  /** Shows it to students or hides it, right away. `name` is for telling so. */
  turn: (row: Row, on: boolean, name: string) => Promise<void>
}

/** One change at a time, as an earlier reading that comes in late would undo a later one on the screen. */
let line = Promise.resolve()

/** Lets the items of a list be shown to students or hidden without opening them. */
export function useShowing(table: Showable, { reload, say }: Tools): Showing {
  /** What was just chosen. It holds until the row is read again. */
  const [chosen, setChosen] = useState<Record<string, { row: Row; on: boolean; busy: boolean }>>({})
  const choiceOf = (row: Row) => {
    const choice = chosen[row.id]
    return choice && (choice.busy || choice.row === row) ? choice : null
  }

  const save = async (row: Row, on: boolean, name: string) => {
    let saved = false
    try {
      await settle()
      await showToStudents(table, row.id, on)
      saved = true
      await reload()
      say(on ? `Students can see ${name}.` : `${name[0].toUpperCase()}${name.slice(1)} is hidden from students.`)
    } catch (error) {
      say(error instanceof Error ? error.message : 'Something went wrong.')
    }
    // Not saved, it goes back to how it was.
    setChosen((now) => ({ ...now, [row.id]: { row, on: saved ? on : row.is_active, busy: false } }))
  }

  return {
    isOn: (row) => choiceOf(row)?.on ?? row.is_active,
    isBusy: (row) => choiceOf(row)?.busy ?? false,
    turn: (row, on, name) => {
      setChosen((now) => ({ ...now, [row.id]: { row, on, busy: true } }))
      line = line.then(() => save(row, on, name))
      return line
    },
  }
}
