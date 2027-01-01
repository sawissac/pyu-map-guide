import { useState } from 'react'
import { saveCourse } from './api'
import { semesterName, type Course, type Semester } from './campus'
import { settle } from './heldDelete'
import type { Tools } from './tools'

/** One change at a time, as an earlier reading that comes in late would undo a later one on the screen. */
let line = Promise.resolve()

/** Lets the courses of a list be taught in a semester or not without opening them. */
export function useTeaching(semester: Semester | null, { reload, say }: Tools) {
  /** What was just chosen, by course and semester, while it is being saved. */
  const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(new Map())
  const keyOf = (course: Course) => `${course.id} ${semester?.id ?? ''}`

  const save = async (course: Course, at: Semester, on: boolean) => {
    try {
      await settle()
      await saveCourse({ ...course, semester: at.id, taught: on, rooms: [] })
      await reload()
      say(on ? `${course.code} is taught in ${semesterName(at)}.` : `${course.code} is not taught in ${semesterName(at)}.`)
    } catch (error) {
      say(error instanceof Error ? error.message : 'Something went wrong.')
    }
    setChosen((now) => new Map([...now].filter(([key]) => key !== `${course.id} ${at.id}`)))
  }

  return {
    isOn: (course: Course) => chosen.get(keyOf(course)) ?? (semester !== null && course.taught.has(semester.id)),
    isBusy: (course: Course) => chosen.has(keyOf(course)),
    /** Starts without rooms. Turned off, it loses those it has in this semester. */
    turn: (course: Course, on: boolean) => {
      if (!semester) return
      setChosen((now) => new Map(now).set(keyOf(course), on))
      line = line.then(() => save(course, semester, on))
    },
  }
}
