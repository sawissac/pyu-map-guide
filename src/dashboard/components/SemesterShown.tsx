import { useState } from 'react'
import { showSemester } from '../lib/api'
import { semesterName, type Semester } from '../lib/campus'
import { settle } from '../lib/heldDelete'
import type { Tools } from '../lib/tools'
import './SemesterShown.css'
import { Switch } from './Switch'

/** Says whether students can look for the courses of a semester on the map. They can for one semester at a time. */
export function SemesterShown({ tools, semester }: { tools: Tools; semester: Semester }) {
  const { campus, reload, say } = tools
  /** What was just chosen, while it is being saved. */
  const [chosen, setChosen] = useState<boolean | null>(null)
  const on = chosen ?? semester.is_current ?? false
  const other = campus.semesters.find((s) => s.is_current && s.id !== semester.id)

  const turn = async (next: boolean) => {
    setChosen(next)
    try {
      await settle()
      await showSemester(next ? semester.id : null)
      await reload()
      say(next ? `Students can search the courses of ${semesterName(semester)}.` : 'Students can search no courses now.')
    } catch (error) {
      say(error instanceof Error ? error.message : 'Something went wrong.')
    }
    setChosen(null)
  }

  return (
    <div className="semester-shown">
      <span className="semester-shown__text">
        Students can search it
        <span className="semester-shown__note" data-testid="semester-shown-message">
          {on ? 'They find its courses and rooms in the building search of the map.' : other ? `They find those of ${semesterName(other)} now.` : 'They find no courses on the map now.'}
        </span>
      </span>
      <Switch label={`Let students search the courses of ${semesterName(semester)}`} on={on} busy={chosen !== null} onChange={(next) => void turn(next)} data-testid="semester-shown-switch" />
    </div>
  )
}
