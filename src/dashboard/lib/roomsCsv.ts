import type { Building, Campus, Room } from './campus'

/* Reads rooms from a CSV file, and works out what they change. Nothing here writes to the database. */

/** How many rooms one file may hold. */
const MOST_ROWS = 5000
/** The tallest a building can be in the dashboard. */
export const MOST_FLOORS = 30

export const EXAMPLE = 'buildingCode,floor,room,descriptions\nPC,1,101,IT Classroom\nPC,2,201,Meeting room\n'

type Column = 'code' | 'floor' | 'room' | 'description'
/** A line of the file with what it says, and its number there. */
export type RoomLine = Record<Column, string> & { line: number }

/** What a column may be called, in small letters only. */
const NAMES: Record<Column, string[]> = {
  code: ['buildingcode', 'code', 'building'],
  floor: ['floor', 'floors', 'floornumber'],
  room: ['room', 'rooms', 'roomnumber', 'roomno', 'number'],
  description: ['description', 'descriptions', 'purpose', 'whatitisfor'],
}
const ORDER: Column[] = ['code', 'floor', 'room', 'description']
const LABELS: Record<Column, string> = { code: 'buildingCode', floor: 'floor', room: 'room', description: 'descriptions' }

const columnOf = (cell: string) => {
  const name = cell.toLowerCase().replace(/[^a-z]/g, '')
  return ORDER.find((column) => NAMES[column].includes(name))
}

/** The text of a file. Excel saves Thai in its own way unless told otherwise. */
export function textOf(bytes: ArrayBuffer): string {
  const [a, b] = new Uint8Array(bytes)
  if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-874').decode(bytes)
  }
}

/** Excel puts a semicolon or a tab between the cells in some countries. */
function separatorOf(text: string): string {
  const first = text.split(/\r?\n|\r/).find((line) => line.trim()) ?? ''
  const count = (mark: string) => first.split(mark).length
  return [',', ';', '\t'].reduce((best, mark) => (count(mark) > count(best) ? mark : best))
}

/** The cells of each line. A cell in quotes may hold separators, line breaks, and quotes written twice. */
function cellsOf(text: string): { cells: string[]; line: number }[] {
  const mark = separatorOf(text)
  const rows: { cells: string[]; line: number }[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let start = 1
  const endCell = () => {
    cells.push(cell.trim())
    cell = ''
  }
  const endRow = () => {
    endCell()
    if (cells.some(Boolean)) rows.push({ cells, line: start })
    cells = []
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const breaks = c === '\n' || (c === '\r' && text[i + 1] !== '\n')
    if (breaks) line += 1
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') cell += text[++i]
      else quoted = false
    } else if (c === '"' && !cell.trim()) quoted = true
    else if (c === mark) endCell()
    else if (breaks) {
      endRow()
      start = line
    } else cell += c
  }
  endRow()
  return rows
}

/** The rooms in a CSV file. The first line may name the columns, in any order. Throws when it is no such file. */
export function readRooms(text: string): RoomLine[] {
  const rows = cellsOf(text.replace(/^\uFEFF/, ''))
  if (rows.length === 0) throw new Error('This file is empty.')
  const named = rows[0].cells.map(columnOf)
  const hasNames = named.filter(Boolean).length > 1
  const columns = hasNames ? named : ORDER
  const missing = ORDER.filter((column) => column !== 'description' && !columns.includes(column))
  if (missing.length > 0) throw new Error(`The first line has no column for ${missing.map((column) => LABELS[column]).join(' and ')}.`)
  const lines = hasNames ? rows.slice(1) : rows
  if (lines.length === 0) throw new Error('This file has no rooms under its first line.')
  if (lines.length > MOST_ROWS) throw new Error(`This file has ${lines.length} lines. Split it into files of ${MOST_ROWS} or fewer.`)
  const last = columns.length - 1
  return lines.map(({ cells, line }) => {
    const at = (column: Column) => {
      const i = columns.indexOf(column)
      if (i < 0) return ''
      // A description with commas in it, but without quotes around it, runs on to the end of the line.
      return column === 'description' && i === last ? cells.slice(i).filter(Boolean).join(', ') : (cells[i] ?? '')
    }
    return { line, code: at('code').toUpperCase(), floor: at('floor'), room: at('room'), description: at('description') }
  })
}

export type RoomRow = Omit<Room, 'id'>
/** A room to write, by its whole name. `was` is what is there now, or null for a new one. */
export type RoomChange = { name: string; row: RoomRow; was: Room | null }
export type RoomPlan = {
  added: RoomChange[]
  updated: RoomChange[]
  /** How many are there already, just as the file has them. */
  same: number
  /** How many lines are left out because a later one is about the same room. */
  repeated: number
  /** Lines that cannot be used, and why. */
  faults: { line: number; text: string }[]
  /** Buildings that turn out to have more floors than was known. */
  taller: { building: Building; floors: number }[]
}

/**
 * What the lines change. A room is known by its code and number, so one that is there already gets the floor and the
 * description of the file, and stays in the building it is in. A line without a description leaves the one there is.
 */
export function planRooms(campus: Campus, lines: RoomLine[]): RoomPlan {
  const codes = new Map(campus.codes.map((c) => [c.code, c]))
  const keyOf = (codeId: string | null, number: string) => `${codeId} ${number.toLowerCase()}`
  const known = new Map(campus.rooms.map((r) => [keyOf(r.code_id, r.number), r]))
  const faults: RoomPlan['faults'] = []
  const changes = new Map<string, RoomChange>()
  let read = 0
  for (const { line, code: typed, floor: level, room, description } of lines) {
    const fault = (text: string) => faults.push({ line, text })
    if (!typed) {
      fault('No building code.')
      continue
    }
    const code = codes.get(typed)
    if (!code) {
      fault(`No building goes by ${typed}.`)
      continue
    }
    const floor = /^\d+$/.test(level) ? Number(level) : 0
    if (floor < 1 || floor > MOST_FLOORS) {
      fault(level ? `“${level}” is not a floor from 1 to ${MOST_FLOORS}.` : 'No floor.')
      continue
    }
    // PC101 is room 101 of PC.
    const rest = room.toUpperCase().startsWith(typed) ? room.slice(typed.length).replace(/^[\s-]+/, '') : ''
    const number = /^\d/.test(rest) ? rest : room
    if (!number) {
      fault('No room.')
      continue
    }
    const key = keyOf(code.id, number)
    const was = known.get(key) ?? null
    const building_id = was?.building_id ?? code.building_id
    if (!building_id) {
      fault(`${typed} has no building. Give it to one first.`)
      continue
    }
    read += 1
    const row = { building_id, code_id: code.id, floor, number: was?.number ?? number, purpose: description || (was?.purpose ?? null) }
    // Taken out first, so that the last line about a room also counts for its place in the list.
    changes.delete(key)
    changes.set(key, { name: `${code.code}${row.number}`, row, was })
  }

  const all = [...changes.values()]
  const isSame = ({ row, was }: RoomChange) => was !== null && was.floor === row.floor && was.purpose === row.purpose
  const top = new Map<string, number>()
  for (const { row } of all) top.set(row.building_id, Math.max(top.get(row.building_id) ?? 0, row.floor))
  return {
    added: all.filter((c) => !c.was),
    updated: all.filter((c) => c.was && !isSame(c)),
    same: all.filter(isSame).length,
    repeated: read - all.length,
    faults,
    taller: campus.buildings.flatMap((building) => {
      const floors = top.get(building.id) ?? 0
      return floors > (building.floors ?? 0) ? [{ building, floors }] : []
    }),
  }
}
