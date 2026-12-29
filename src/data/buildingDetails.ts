/** What can be told about a building, past what campus.ts has. Anything left out is shown as not added yet. */
export type BuildingDetail = {
  about?: string
  floors?: number
  /** Room names, a list for each floor from the ground up. */
  rooms?: string[][]
  /** What a room is for, by its name. Rooms left out are not said to be for anything. */
  uses?: Record<string, string>
  /** Rooms that go by its code but are in another building. */
  elsewhere?: { room: string; building: string; floor: number }[]
  /** The rooms are stand-ins. Not said anywhere on screen at present. */
  sample?: boolean
}

/** Rooms under the building's code and numbered by floor, PC101, PC102 and on, then PC201, for as long as the real ones are not known. */
const sampleRooms = (code: string, floors: number, each: number) => Array.from({ length: floors }, (_, floor) => Array.from({ length: each }, (_, room) => `${code}${(floor + 1) * 100 + room + 1}`))

/* By landmark id in campus.ts. Floor counts are those of the 3D models, which were made after photographs. */
export const BUILDING_DETAILS: Record<string, BuildingDetail> = {
  pc: { about: 'Home of Graduate and International Studies.', floors: 4, rooms: sampleRooms('PC', 4, 7), uses: { PC103: 'Teachers’ office' }, sample: true },
  sr: { about: 'The university library.', floors: 4 },
  ch: { floors: 4 },
  cp: { about: 'Home of Science and Technology.', floors: 4 },
  pv: { about: 'Home of the Faculty of Law.', floors: 4 },
  gk: { about: 'A building of classrooms.', floors: 2 },
  ec: { about: 'Home of Religious Affairs.', floors: 2 },
  nehemiah: { floors: 2 },
  panyajarn: { floors: 2 },
  vv: { about: 'Home of Information Technology.' },
  pg: { about: 'The Office of the President.' },
  pt: { about: 'Home of Social Science.' },
  bb: { about: 'Home of Humanities.' },
  tr: { about: 'Home of Business Administration.' },
  ps: { about: 'Home of Communication Arts.' },
}
