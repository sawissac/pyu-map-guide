import type { AddedPlot } from '../lib/addedPlots'
import type { MapPoint, Plot } from './types'

/*
 * What the university's own campus maps show and the street map leaves out.
 * Those maps are illustrations and not to scale, so shapes here are fitted by
 * eye between the traced roads and buildings.
 */

export const CAMPUS_NAME = {
  name: 'PAYAP University',
}

/** What a landmark is used for. Picks its icon. */
export type LandmarkUse =
  | 'arena'
  | 'students'
  | 'faith'
  | 'graduate'
  | 'chapel'
  | 'library'
  | 'computing'
  | 'shop'
  | 'office'
  | 'hall'
  | 'president'
  | 'science'
  | 'society'
  | 'humanities'
  | 'business'
  | 'law'
  | 'media'
  | 'classrooms'
  | 'store'
  | 'sport'
  | 'gate'
  | 'stop'
  | 'atm'

/** Somewhere on the map that can be picked, labelled and walked to. */
export type Landmark = {
  id: string
  /** Codes the building goes by, as many as there are. The main one, which is on the campus map, comes first. */
  codes?: string[]
  name: string
  /** Name of the building in English, as OpenStreetMap or the campus map spells it. For other places, where they are. */
  detail: string
  /** Thai name on the campus map. Kept for reference; the page shows English. */
  localName?: string
  use: LandmarkUse
  /** Name of the icon chosen for it in the dashboard, to show in place of its codes. See landmarkIcons.ts. */
  icon?: string
  /** Footprints in buildings.ts that belong to it. */
  footprints: string[]
  roofColor: string
  /** Where it stands, for one that was added in the dashboard and has no shape in the code. */
  at?: MapPoint
  /** Where the small building stands that the map gives it, if there is room near its spot. */
  plot?: AddedPlot
  /** Whether work is going on there, which the 3D map then shows. */
  underConstruction?: boolean
  /** Where the close-up looks from, in degrees around it, for a building whose front faces away from the usual side. 0 looks due north. */
  azimuth?: number
}

export const CAMPUS_BUILDINGS: Landmark[] = [
  { id: 'arena', name: 'Saithantham Arena', detail: 'Sports and events hall', localName: 'อาคารสายธารธรรม', use: 'arena', footprints: ['b94'], roofColor: '#ecc06a', azimuth: -60 },
  { id: 'student-development', name: 'Student Development', detail: 'Pantagorn Building', localName: 'อาคารพันธกร', use: 'students', footprints: ['b72'], roofColor: '#b8743f', azimuth: 24 },
  { id: 'ec', codes: ['EC'], name: 'Religious Affairs', detail: 'Eksampan Building', localName: 'อาคารเอกสัมพันธ์', use: 'faith', footprints: ['b76'], roofColor: '#64824f', azimuth: -38 },
  { id: 'pc', codes: ['PC'], name: 'Graduate and International Studies', detail: 'Pentecost Building', localName: 'อาคารเพ็นเทคอสต์', use: 'graduate', footprints: ['b87'], roofColor: '#e8745f', azimuth: 50 },
  { id: 'chapel', name: 'Henry R. Luce Chapel', detail: 'University chapel', localName: 'โบสถ์เฮนรี่ ลูซ', use: 'chapel', footprints: ['b68'], roofColor: '#d8694a' },
  { id: 'sr', codes: ['SR'], name: 'Sirindhorn Learning Resource Center', detail: 'University library', localName: 'อาคารศูนย์ทรัพยากรการเรียนรู้สิรินธร', use: 'library', footprints: ['b123', 'b73'], roofColor: '#8465b8', azimuth: -2 },
  { id: 'vv', codes: ['VV'], name: 'Information Technology', detail: 'Vivorn Building', localName: 'อาคารวิวรณ์', use: 'computing', footprints: ['b66', 'vv-hall', 'b67'], roofColor: '#a08142', azimuth: -160 },
  { id: 'pete-cafe', name: 'Pete Cafe', detail: 'Coffee shop', localName: 'Pete Cafe', use: 'shop', footprints: ['pete'], roofColor: '#9a5a48', azimuth: -25 },
  { id: 'canteen', name: 'Canteen', detail: 'University canteen', localName: 'โรงอาหาร', use: 'shop', footprints: ['b119'], roofColor: '#a8665a', azimuth: 65 },
  { id: 'boonnak-shop', name: 'Boonnak Shop', detail: 'Campus shop', localName: 'บุนนาคช็อป', use: 'shop', footprints: ['b56'], roofColor: '#b0763c' },
  { id: 'panyajarn', name: 'Panyajarn', detail: 'Panyajarn Building', localName: 'อาคารปัญญาจารย์', use: 'office', footprints: ['b49'], roofColor: '#a58a45', azimuth: 158 },
  { id: 'pg', codes: ['PG'], name: 'Office of the President', detail: 'Patomgarn Building', localName: 'อาคารปฐมกาล', use: 'president', footprints: ['b58'], roofColor: '#93884a', azimuth: -112 },
  { id: 'ch', codes: ['CH'], name: 'Chaloem Prakiat', detail: 'Chaloem Prakiat Building', localName: 'อาคารเฉลิมพระเกียรติ', use: 'hall', footprints: ['b59'], roofColor: '#b9673c', azimuth: 158 },
  { id: 'cp', codes: ['CP'], name: 'Science and Technology', detail: 'Chumpon Building', localName: 'อาคารชุมพล', use: 'science', footprints: ['b122'], roofColor: '#b9673c', azimuth: 158 },
  { id: 'nehemiah', name: 'Nehemiah', detail: 'Nehemiah Building', localName: 'อาคารเนหะมีห์', use: 'hall', footprints: ['b46'], roofColor: '#a98438' },
  { id: 'pt', codes: ['PT'], name: 'Social Science', detail: 'Pantasanya Building', localName: 'อาคารพันธสัญญา', use: 'society', footprints: ['b45'], roofColor: '#d4453a', azimuth: 62 },
  { id: 'bb', codes: ['BB'], name: 'Humanities', detail: 'Benjaban Building', localName: 'อาคารเบญจบรรณ', use: 'humanities', footprints: ['b117'], roofColor: '#d4453a', azimuth: 62 },
  { id: 'tr', codes: ['TR'], name: 'Business Administration', detail: 'Trinity Building', localName: 'อาคารทรินิตี้', use: 'business', footprints: ['b114'], roofColor: '#d4453a', azimuth: 62 },
  { id: 'pv', codes: ['PV'], name: 'Faculty of Law', detail: 'Puvinichchai (Judges) Building', localName: 'อาคารวินิจฉัย', use: 'law', footprints: ['e1'], roofColor: '#b8743f', azimuth: -136 },
  { id: 'ps', codes: ['PS'], name: 'Communication Arts', detail: 'Pragasoke Building', localName: 'อาคารประกาศก', use: 'media', footprints: ['b25'], roofColor: '#ea7250', azimuth: -158 },
  { id: 'gk', codes: ['GK'], name: 'Classrooms', detail: 'Gittikoon Building', localName: 'อาคารกิตติคุณ', use: 'classrooms', footprints: ['b18'], roofColor: '#ea7250', azimuth: 150 },
]

/** Places people walk to that are not campus buildings. Positions from OpenStreetMap. */
export const PLACES: Landmark[] = [
  { id: 'sport-field', name: 'Sport field', detail: 'Track, football pitch and courts', use: 'sport', footprints: [], roofColor: '#d97c4f' },
  { id: 'v-residence-a', codes: ['A'], name: 'V Residence, Building A', detail: 'Condominium, north of the campus', use: 'hall', footprints: ['vres-north'], roofColor: '#cfc6b4', azimuth: 70 },
  { id: 'v-residence-b', codes: ['B'], name: 'V Residence, Building B', detail: 'Condominium, north of the campus', use: 'hall', footprints: ['b103'], roofColor: '#cfc6b4', azimuth: 70 },
  { id: 'v-community', name: 'V Community', detail: 'Restaurants, shops and offices, north of the campus', use: 'shop', footprints: ['b128', 'vc-shabu', 'vc-pavilion', 'b99', 'vc-row', 'vc-kuma', 'vc-mindspace', 'vc-kiosk-1', 'vc-kiosk-2', 'b129'], roofColor: '#d8c9ab', azimuth: -70 },
  { id: 'main-gate', name: 'Main Gate', detail: 'By the highway', use: 'gate', footprints: ['gate-main'], roofColor: '#8a8f93' },
  { id: 'west-gate-house', name: 'West Gate', detail: 'By the river', use: 'gate', footprints: ['gate-west'], roofColor: '#6f8794' },
  { id: 'stop-main', name: 'Songthaew Stop', detail: 'Inside the Main Gate', use: 'stop', footprints: ['stop-main'], roofColor: '#c22f28' },
  { id: 'stop-boonnak', name: 'Songthaew Stop', detail: 'Near Boonnak Shop', use: 'stop', footprints: ['stop-boonnak'], roofColor: '#c22f28' },
  { id: 'atm-boonnak', name: 'ATM', detail: 'Beside Boonnak Shop', use: 'atm', footprints: ['atm-boonnak'], roofColor: '#2f8a57' },
  { id: 'atm-ptt', name: 'ATM', detail: 'PTT station, by the highway', use: 'atm', footprints: ['atm-ptt'], roofColor: '#1e7fc2' },
  { id: 'seven-ptt', name: '7-Eleven', detail: 'PTT station, by the highway', use: 'store', footprints: ['b120'], roofColor: '#2f8a57' },
]

export const LANDMARKS: Landmark[] = [...CAMPUS_BUILDINGS, ...PLACES]

/**
 * The chapel has four gabled arms around its tower. `reach` goes from the middle to the tip of an arm. `turn` is the
 * direction of the arm with the entrance, in degrees clockwise from east. Read off satellite pictures.
 */
export const CHAPEL = { footprint: 'b68', centre: [756, 694] as MapPoint, reach: 45, turn: 150 }

/**
 * The Faculty of Law. Its long front looks to the north-west. The outline is OpenStreetMap's, with the porch added.
 */
export const LAW: Plot = {
  footprint: 'e1',
  centre: [2753, 699],
  turn: -30,
  walls: [-78, -90, -18, -101, 24, -90, 84, 18, 26, 87, -40, 20],
  doors: [{ at: [3, -101], out: [0, -1] }],
}

/** The library. Its front looks south over the avenue, with the entrance standing out in the middle. */
export const LIBRARY: Plot = {
  footprint: 'b123',
  centre: [1327, 579],
  turn: 16,
  walls: [-25, -82, 57, -10, 94, 72, 34, 58, 0, 72, -17, 84, -39, 72, -56, 58, -92, 72, -150, 52, -210, -4, -150, -34],
  doors: [{ at: [-28, 84], out: [0, 1] }],
}
/** The part of the library across the lane. */
export const LIBRARY_EAST: Plot = {
  footprint: 'b73',
  centre: [1327, 579],
  turn: 16,
  walls: [100, -95, 162, -48, 194, 58, 152, -37],
  doors: [{ at: [152, 10], out: [-1, 0] }],
}

/** The Pentecost Building. Its long side looks east, and the roundabout lies off its south-east corner. */
export const GRADUATE: Plot = {
  footprint: 'b87',
  centre: [945, 440],
  turn: -1.5,
  walls: [-62, -94, -19, -70, 55, -19, 69, 20, 55, 88, -19, 110, -62, 40, -111, -40],
  doors: [
    { at: [80, 0.5], out: [1, 0] },
    { at: [-7, 98], out: [0, 1] },
  ],
}

/** The Office of the President. It is entered from the west, under a canopy that reaches over the drive. */
export const PRESIDENT: Plot = {
  footprint: 'b58',
  centre: [827, 880],
  turn: 13.5,
  walls: [-48, -90, 30, -10, 65, 57, -20, -10],
  doors: [{ at: [-54, -22], out: [-1, 0] }],
}

/**
 * Student Development, the Pantagorn Building: two brown wings around a courtyard, a pavilion with an orange roof north
 * of them, and a terrace to the south. The steps lead down to the west gate.
 */
export const STUDENTS: Plot = {
  footprint: 'b72',
  centre: [530, 571],
  turn: -6.5,
  walls: [-53, -42, 0, -56, 44, -8, 56, 80, 38, 85, 12, 80, -14, 66, -28, 76, -44, 66],
  doors: [{ at: [25, 85], out: [0, 1] }],
  clear: [[-1, 80, 41, 126], [41, 80, 73, 96], [-46, 76, -26, 92]],
}

/**
 * Saithantham Arena: eight sides around a raised middle, with the entrance under a folded roof in the west. Read off
 * satellite pictures, and fitted between the roads of the street map.
 */
export const ARENA: Plot = {
  footprint: 'b94',
  centre: [696, 297],
  turn: 0,
  // Only the box around it. The walls themselves are in arena.ts.
  walls: [-79, -88, 79, 88],
  doors: [
    { at: [-118, 0], out: [-1, 0] },
    { at: [95, 0], out: [1, 0] },
    { at: [-2, 103], out: [0, 1] },
  ],
  clear: [[-124, -46, -66, 44], [68, -8, 99, 8], [-11, 74, 7, 107]],
}

/**
 * Outlines of the arena, from `ARENA.centre`: the eight corners of its roof, the raised middle, and all it covers. Then
 * two corners of the paving under its porch, and how far the ring road around it is from the centre, east and south.
 */
export const ARENA_OUTLINE: { eight: MapPoint[]; middle: MapPoint; all: MapPoint[]; forecourt: [MapPoint, MapPoint]; ring: MapPoint } = {
  eight: [[-31, -88], [31, -88], [79, -48], [79, 48], [31, 88], [-31, 88], [-79, 48], [-79, -48]],
  middle: [44, 48],
  all: [[-31, -88], [31, -88], [79, -48], [79, 48], [31, 88], [-31, 88], [-79, 48], [-101, 45], [-101, 9], [-116, -14], [-98, -46], [-79, -48]],
  forecourt: [[-119, -45], [-66, 43]],
  ring: [102, 110],
}

/**
 * The EC Building: a long wing with its front to the south and one that runs on south from its east end. A balcony with
 * a ramp and stairs is before the front, and a carport south of the east wing.
 */
export const EC: Plot = {
  footprint: 'b76',
  centre: [704, 546],
  turn: -5,
  walls: [-46, -39, 48, 35, 20, 4],
  doors: [
    { at: [-24, 30], out: [0, 1] },
    { at: [15, 18], out: [1, 0] },
  ],
  // Nothing grows around it.
  clear: [[-96, -72, 96, 110]],
}

/**
 * The Panyajarn Building: a two-storey front that looks north over its car park, a low house east of that, and lower
 * parts to the west and south. Read off satellite pictures.
 */
export const PANYAJARN: Plot = {
  footprint: 'b49',
  centre: [644, 970],
  turn: 14,
  // Only the box around it. The walls themselves are in panyajarn.ts.
  walls: [-75, -52, 80, 53],
  // None set, so walking routes are worked out from the outline as for a plain building.
  doors: [],
  // Nothing grows around it.
  clear: [[-86, -112, 92, 84]],
}

/** Outline of all that the Panyajarn Building covers, from `PANYAJARN.centre`. */
export const PANYAJARN_OUTLINE: MapPoint[] = [[-74, 1], [23, 1], [23, -52], [80, -52], [80, -24], [30, -24], [30, 34], [-15, 34], [-15, 52], [-35, 52], [-35, 33], [-74, 33]]

/**
 * The Nehemiah Building: a long wing with its front to the south, and a short one that runs north from its west end.
 */
export const NEHEMIAH: Plot = {
  footprint: 'b46',
  centre: [528, 1137],
  turn: 16,
  walls: [-70, -38, -30, -4, 79, 36],
  // None set, so walking routes are worked out from the outline as for a plain building.
  doors: [],
  // Nothing grows around it.
  clear: [[-92, -58, 100, 58]],
}

/** The Pantasanya (PT) Building: a long wing with a block at its end, and a stair tower on the east. */
export const PANTASANYA: Plot = {
  footprint: 'b45',
  centre: [790, 1150],
  turn: 16,
  walls: [-80, -34, -28, -15, 109, 21, -28, 42],
  doors: [],
  // Nothing grows around it.
  clear: [[-92, -46, 134, 54]],
}

/** The Benjaban (BB) Building: a long wing with a block at its end, and a stair tower on the east. */
export const BENJABAN: Plot = {
  footprint: 'b117',
  centre: [1009, 1022],
  turn: 15,
  walls: [8, -44, 66, 50, 8, 20, -126, -20],
  doors: [],
  // Nothing grows around it.
  clear: [[-138, -56, 92, 62]],
}

/** The Trinity (TR) Building: a long wing with a block at its end, and a stair tower on the east. */
export const TRINITY: Plot = {
  footprint: 'b114',
  centre: [1077, 1169],
  turn: 16,
  walls: [-136, -22, -92, 12, 28, -40, 84, 46],
  doors: [],
  // Nothing grows around it.
  clear: [[-148, -52, 110, 58]],
}

/** The Pragasoke (PS) Building: two wings that stand forward to the north, with a court between them. */
export const PRAGASOKE: Plot = {
  footprint: 'b25',
  centre: [583, 1372],
  turn: 16,
  walls: [-78, -44, -22, -14, 18, -44, 74, 60],
  doors: [],
  // Nothing grows around it.
  clear: [[-98, -72, 90, 72]],
}

/** The Gittikoon (GK) Building: two wings with wide steps between them. */
export const GITTIKOON: Plot = {
  footprint: 'b18',
  centre: [770, 1363],
  turn: 16.5,
  walls: [-12, -34, 114, 6, 24, 37, -84, -7],
  doors: [],
  // Nothing grows around it.
  clear: [[-94, -70, 124, 46]],
}

/** The Chaloem Prakiat (CH) Building. */
export const CHALOEM_PRAKIAT: Plot = {
  footprint: 'b59',
  centre: [1280, 817],
  turn: 14,
  walls: [-112, -56, -70, -14, 64, -48, 106, 40],
  doors: [],
  // Nothing grows around it.
  clear: [[-122, -66, 116, 50]],
}

/** The Chumpon (CP) Building. */
export const CHUMPON: Plot = {
  footprint: 'b122',
  centre: [1478, 910],
  turn: 14,
  walls: [-66, -112, 6, -30, 122, 28, 44, 74],
  doors: [],
  // Nothing grows around it.
  clear: [[-76, -120, 132, 84]],
}

/** Pete Cafe, a small coffee shop west of the Pentecost Building. Not in the street map. */
export const PETE_CAFE: Plot = {
  footprint: 'pete',
  centre: [840, 543],
  turn: 0,
  walls: [-12, -9, 12, 9],
  doors: [],
  // Nothing grows around it.
  clear: [[-30, -14, 17, 20]],
}

/** The canteen, an open hall among the trees south of Boonnak Shop. */
export const CANTEEN: Plot = {
  footprint: 'b119',
  centre: [232, 996],
  turn: -12,
  walls: [-44, -26, 44, 26],
  doors: [],
  // Nothing grows around it.
  clear: [[-58, -36, 58, 36]],
}

/** The south block of V Residence, a condominium north of the campus. */
export const V_RESIDENCE_SOUTH: Plot = {
  footprint: 'b103',
  centre: [835, 46],
  turn: 6,
  walls: [-40, -21, 40, 21],
  doors: [],
  // Nothing grows around it.
  clear: [[-54, -33, 54, 33]],
}

/** The north block of V Residence, across the yard from the south one. */
export const V_RESIDENCE_NORTH: Plot = {
  footprint: 'vres-north',
  centre: [822, -36],
  turn: -2,
  walls: [-40, -21, 40, 21],
  doors: [],
  // Nothing grows around it.
  clear: [[-54, -32, 54, 32]],
}

/** The guard's booth at the gate by the highway. */
export const MAIN_GATE: Plot = {
  footprint: 'gate-main',
  centre: [1674, 772],
  turn: 36,
  walls: [-10, -10, 10, 10],
  doors: [],
  // Nothing grows around it.
  clear: [[-19, -14, 19, 18]],
}

/** The guardhouse at the west gate. */
export const WEST_GATE: Plot = {
  footprint: 'gate-west',
  centre: [136, 955],
  turn: -70,
  walls: [-10, -10, 10, 10],
  doors: [],
  // Nothing grows around it.
  clear: [[-19, -14, 19, 18]],
}

/** A songthaew stop inside the main gate. Where it stands is a guess. */
export const STOP_MAIN: Plot = {
  footprint: 'stop-main',
  centre: [1635, 797],
  turn: 197,
  walls: [-19, -9, 19, 9],
  doors: [],
  // Nothing grows around it.
  clear: [[-28, -13, 28, 17]],
}

/** A songthaew stop across from the canteen. Where it stands is a guess. */
export const STOP_BOONNAK: Plot = {
  footprint: 'stop-boonnak',
  centre: [297, 922],
  turn: 246,
  walls: [-19, -9, 19, 9],
  doors: [],
  // Nothing grows around it.
  clear: [[-28, -13, 28, 17]],
}

/** The cash machine beside Boonnak Shop. */
export const ATM_BOONNAK: Plot = {
  footprint: 'atm-boonnak',
  centre: [266, 852],
  turn: -13.5,
  walls: [-7, -5, 7, 5],
  doors: [],
  // Nothing grows around it.
  clear: [[-16, -9, 16, 13]],
}

/** The cash machine by the PTT station. */
export const ATM_PTT: Plot = {
  footprint: 'atm-ptt',
  centre: [1927, 988],
  turn: -28,
  walls: [-7, -5, 7, 5],
  doors: [],
  // Nothing grows around it.
  clear: [[-16, -9, 16, 13]],
}

/** The Vivorn (VV) Building: a long wing along the road that bends into a shorter one. */
export const VIVORN: Plot = {
  footprint: 'b66',
  centre: [1040, 690],
  turn: -28,
  walls: [-161, -19, 66, 77],
  doors: [],
  // Nothing grows around it.
  clear: [[-172, -42, -10, 34], [-20, -42, 80, 90]],
}

/** The round hall behind the bend of the Vivorn Building. Not in the street map. */
export const VIVORN_HALL: Plot = {
  footprint: 'vv-hall',
  centre: [1022, 757],
  turn: -28,
  walls: [-23, -23, 23, 23],
  doors: [],
  // Nothing grows around it.
  clear: [[-30, -30, 30, 30]],
}

/** The low building past the east end of the Vivorn Building. */
export const VIVORN_SHED: Plot = {
  footprint: 'b67',
  centre: [1153, 692],
  turn: 16,
  walls: [-13, -28, 13, 28],
  doors: [],
  // Nothing grows around it.
  clear: [[-19, -34, 19, 34]],
}

/*
 * V Community: shops, restaurants and offices around a car park, east of V Residence. Positions and sizes are read off the
 * view from above on Google Maps, laid over this map.
 */

/** The long row in the north, four storeys high. It ends a little short of the real one, to leave room for the lane. */
export const V_ROW: Plot = {
  footprint: 'vc-row',
  centre: [992, -137],
  turn: -2.6,
  walls: [-18, -48, 18, 48],
  doors: [{ at: [25, 30], out: [1, 0] }],
  clear: [[-22, -52, 30, 56]],
}

/** The restaurant with wooden screens at the front and a balcony over the garden. */
export const V_LUMDEE: Plot = {
  footprint: 'b128',
  centre: [1097, -4],
  turn: 16,
  walls: [-29, -14, 29, 43],
  doors: [{ at: [-31, 8], out: [-1, 0] }],
  clear: [[-36, -20, 44, 50]],
}

/** The restaurant north of it, with a green ramp between the two. */
export const V_SHABU: Plot = {
  footprint: 'vc-shabu',
  centre: [1108, -40],
  turn: 2,
  walls: [-36, -15, 36, 15],
  doors: [],
  clear: [[-60, -18, 68, 22]],
}

/** The round pavilion at the end of the red walkway. */
export const V_PAVILION: Plot = {
  footprint: 'vc-pavilion',
  centre: [1114, 54],
  turn: 7.4,
  walls: [-7, -7, 7, 7],
  doors: [],
  clear: [[-150, -20, 18, 16]],
}

/** Shops and a clinic under one flat roof, south of the walkway. */
export const V_SOUTH: Plot = {
  footprint: 'b99',
  centre: [1074, 85],
  turn: 7.4,
  walls: [-42, -20, 42, 20],
  doors: [],
  clear: [[-46, -34, 46, 24]],
}

/** Small offices with a roof for cars before them, and two water tanks behind. */
export const V_KUMA: Plot = {
  footprint: 'vc-kuma',
  centre: [1107, -72],
  turn: 2,
  walls: [-18, -9, 18, 8],
  doors: [],
  clear: [[-24, -36, 22, 14]],
}

/** The long low building of Mindspace, by the highway. */
export const V_MINDSPACE: Plot = {
  footprint: 'vc-mindspace',
  centre: [1160, -100],
  turn: 12.5,
  walls: [-12, -29, 12, 29],
  doors: [],
  clear: [[-22, -34, 18, 34]],
}

/** Two grey sheds side by side, east of that. */
export const V_SHEDS: Plot = {
  footprint: 'vc-sheds',
  centre: [1214, -104],
  turn: 13,
  walls: [-25, -18, 25, 18],
  doors: [],
  clear: [[-29, -22, 29, 22]],
}

/** Three small shops in the middle of the car park. */
export const V_KIOSKS: Plot[] = [
  { footprint: 'vc-kiosk-1', centre: [977, -54], turn: 0, walls: [-7, -11, 7, 11], doors: [], clear: [[-9, -13, 9, 13]] },
  { footprint: 'vc-kiosk-2', centre: [1012, -38], turn: 13, walls: [-7, -23, 7, 23], doors: [], clear: [[-12, -27, 12, 27]] },
  { footprint: 'b129', centre: [1000, 8], turn: 9, walls: [-10, -8, 10, 8], doors: [], clear: [[-13, -11, 13, 11]] },
]

/** Low buildings beside V Residence: one with a blue roof, and the store south of it. */
export const V_BLUE: Plot = {
  footprint: 'b102',
  centre: [908, 46],
  turn: 6,
  walls: [-14, -20, 24, 9],
  doors: [],
  clear: [[-18, -24, 46, 13]],
}
export const V_STORE: Plot = {
  footprint: 'b100',
  centre: [944, 78],
  turn: 4.5,
  walls: [3, -27, 44, 13, -52, -4],
  doors: [],
  clear: [[-56, -8, 48, 17], [0, -31, 48, 17]],
}

/** The yard in the north-west: a shed with a blue roof, a grey one, and two shipping containers. */
export const V_YARD: Plot[] = [
  { footprint: 'vc-shed-blue', centre: [886, -128], turn: 0, walls: [-8, -26, 8, 26], doors: [], clear: [[-10, -28, 10, 28]] },
  { footprint: 'vc-shed-grey', centre: [911, -154], turn: -2, walls: [-10, -27, 10, 27], doors: [], clear: [[-12, -29, 12, 29]] },
  { footprint: 'vc-containers', centre: [961, -115], turn: -2.6, walls: [-8, -14, 8, 14], doors: [], clear: [[-10, -17, 10, 17]] },
]

export const V_COMMUNITY: Plot[] = [V_ROW, V_LUMDEE, V_SHABU, V_PAVILION, V_SOUTH, V_KUMA, V_MINDSPACE, V_SHEDS, ...V_KIOSKS, V_BLUE, V_STORE, ...V_YARD]

/** Every building with a model of its own, but for the chapel. */
export const PLOTS: Plot[] = [MAIN_GATE, WEST_GATE, STOP_MAIN, STOP_BOONNAK, ATM_BOONNAK, ATM_PTT, V_RESIDENCE_SOUTH, V_RESIDENCE_NORTH, CANTEEN, PRAGASOKE, GITTIKOON, CHALOEM_PRAKIAT, CHUMPON, PETE_CAFE, ARENA, EC, PANTASANYA, BENJABAN, TRINITY, NEHEMIAH, PANYAJARN, LAW, LIBRARY, LIBRARY_EAST, GRADUATE, PRESIDENT, STUDENTS, VIVORN, VIVORN_HALL, VIVORN_SHED, ...V_COMMUNITY]

/** The Thai flag, halfway along the bank between the west pond and the avenue. */
export const FLAGPOLE: MapPoint = [600, 852]

/** Standing water. Corners are rounded off when the ground is modelled. */
export const PONDS: { id: string; points: MapPoint[] }[] = [
  { id: 'north-pond', points: [[694, -30], [764, -30], [768, 60], [756, 98], [704, 96], [692, 60]] },
  { id: 'chapel-pond', points: [[815, 604], [848, 594], [878, 628], [884, 664], [862, 698], [828, 711], [813, 690], [819, 645]] },
  { id: 'west-pond', points: [[608, 704], [640, 748], [667, 800], [600, 846], [530, 886], [500, 842], [473, 783], [540, 744]] },
  { id: 'great-lake', points: [[1240, 150], [1272, 104], [1244, 52], [1238, 10], [1258, -30], [1283, -62], [1384, -62], [1414, -38], [1436, 14], [1452, 56], [1490, 74], [1540, 110], [1592, 180], [1640, 270], [1690, 380], [1728, 480], [1742, 570], [1728, 640], [1690, 678], [1632, 688], [1582, 655], [1556, 590], [1538, 520], [1490, 470], [1420, 442], [1330, 425], [1255, 370], [1215, 290], [1212, 215]] },
  { id: 'covenant-pond-north', points: [[650, 1096], [700, 1062], [770, 1022], [814, 1010], [840, 1042], [856, 1084], [846, 1126], [796, 1112], [768, 1076], [716, 1088], [686, 1122], [660, 1124]] },
  { id: 'covenant-pond-south', points: [[704, 1208], [738, 1200], [778, 1188], [850, 1211], [900, 1224], [950, 1232], [1004, 1240], [1056, 1254], [1036, 1270], [985, 1288], [930, 1296], [870, 1291], [800, 1264], [742, 1238]] },
  { id: 'trinity-pond', points: [[1216, 1010], [1262, 970], [1326, 962], [1396, 992], [1460, 1022], [1498, 1052], [1478, 1080], [1400, 1110], [1310, 1140], [1240, 1158], [1206, 1130], [1200, 1075]] },
  { id: 'exit-lake', points: [[1700, 962], [1756, 948], [1790, 978], [1802, 1050], [1850, 1082], [1880, 1112], [1866, 1148], [1800, 1166], [1710, 1172], [1654, 1150], [1632, 1100], [1644, 1045], [1670, 992]] },
  { id: 'verge-pond', points: [[1346, -312], [1429, -300], [1453, -284], [1459, -259], [1460, -200], [1398, -232], [1360, -267]] },
  { id: 'law-pond', points: [[2881, 823], [2946, 798], [2921, 732], [2855, 757]] },
]

/** Running track around a football pitch. Position and size from OpenStreetMap. */
export const TRACK = { centre: [447, -55.5] as MapPoint, halfWidth: 99, halfStraight: 115, laneBand: 21 }

export type Court = {
  id: 'basketball' | 'volleyball'
  corner: MapPoint
  size: [number, number]
  /** Playing areas side by side on it. OpenStreetMap maps the outline only, so this is what fits at real size. */
  count: number
  /** The way in through the fence. The fence and its gate are not on the maps. `at` is a y. */
  gate: { side: 'west' | 'east'; at: number }
}

/** Courts south of the track, from OpenStreetMap. */
export const COURTS: Court[] = [
  { id: 'basketball', corner: [318, 223], size: [88, 96], count: 2, gate: { side: 'east', at: 255 } },
  { id: 'volleyball', corner: [439, 220], size: [82, 106], count: 3, gate: { side: 'west', at: 255 } },
]

export type CarPark = {
  id: string
  points: MapPoint[]
  /** Direction the rows of bays run, in degrees clockwise from east. */
  rowAngle: number
  /** Where the rows lie, across from the middle of the lot. Left out, they are spaced evenly from the middle. */
  rows?: number[]
  /** Bays on one side of each row only: 1 for the side further across, -1 for the other. */
  oneSided?: 1 | -1
  /** Of its paving, where that is not tar. */
  color?: string
  /** Beds of grass in the paving. */
  beds?: MapPoint[][]
  /** Cars outside the rows, with the direction each points in, in degrees clockwise from east. */
  cars?: { at: MapPoint; heading: number }[]
}

export const CAR_PARKS: CarPark[] = [
  { id: 'west-car-park', points: [[308, 866], [430, 806], [545, 1008], [390, 1066], [362, 1020]], rowAngle: -23 },
  { id: 'panyajarn-car-park', points: [[598, 898], [668, 864], [712, 862], [682, 906], [656, 938], [616, 930]], rowAngle: -31 },
  // Its rows lie either side of the lane through the middle.
  { id: 'college-car-park', points: [[874, 232], [1040, 230], [1050, 324], [874, 324]], rowAngle: 0, rows: [-23.5, 22.5] },
  { id: 'south-car-park', points: [[1208, 1252], [1310, 1208], [1424, 1161], [1436, 1268], [1400, 1318], [1320, 1352], [1212, 1376]], rowAngle: 66 },
  { id: 'law-car-park', points: [[2524, 672], [2598, 645], [2630, 701], [2616, 710], [2652, 779], [2676, 764], [2719, 851], [2630, 903], [2586, 833], [2604, 824]], rowAngle: 61 },
  // V Community: the car park in the middle, the one along the long row, the yard before the small offices, and the one
  // with the containers. Cars and beds stand where the view from above has them.
  {
    id: 'v-court',
    points: [[901, -78], [1076, -78], [1076, 36], [901, 36]],
    rowAngle: 90,
    rows: [70, 11.5],
    beds: [
      [[949, -66], [959, -66], [962, 26], [954, 26]],
      [[989, -70], [1002, -70], [1000, -20], [984, -10], [981, -34]],
      [[1056, -22], [1070, -18], [1056, 26], [1040, 26]],
      [[990, 21], [1010, 24], [1008, 30], [986, 27]],
    ],
    cars: [
      { at: [1066, -62], heading: 8 },
      { at: [1064, -50], heading: 4 },
      { at: [1062, -24], heading: 14 },
      { at: [1031, -34], heading: 106 },
    ],
  },
  { id: 'v-row-park', points: [[1013, -180], [1083, -180], [1060, -78], [1013, -78]], rowAngle: 90, rows: [22], oneSided: -1, cars: [{ at: [1064, -166], heading: 92 }, { at: [1063, -148], heading: 268 }] },
  {
    id: 'v-kuma-yard',
    points: [[1078, -112], [1140, -112], [1134, -58], [1072, -58]],
    rowAngle: 0,
    rows: [],
    cars: [{ at: [1096, -90], heading: 92 }, { at: [1107, -90], heading: 90 }, { at: [1118, -90], heading: 272 }],
  },
  // The path of grey stones under the awning, and the tan paving that leads from the drive to the garden.
  { id: 'v-path', points: [[1030, 47], [1106, 57], [1104, 67], [1028, 57]], rowAngle: 0, rows: [], color: '#8f948e' },
  { id: 'v-forecourt', points: [[1033, 31], [1050, 31], [1112, 48], [1111, 54], [1032, 41]], rowAngle: 0, rows: [], color: '#b99a78' },
  { id: 'v-yard', points: [[898, -124], [924, -124], [924, -182], [972, -182], [976, -88], [926, -90], [898, -97]], rowAngle: 0, rows: [], beds: [[[900, -118], [914, -118], [914, -100], [900, -100]]] },
]
