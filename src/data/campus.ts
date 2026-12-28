import type { MapPoint } from './types'

/*
 * What the university's own campus maps show and the street map leaves out.
 * Those maps are illustrations and not to scale, so shapes here are fitted by
 * eye between the traced roads and buildings.
 */

export const CAMPUS_NAME = {
  name: 'PAYAP University',
  tagline: 'Caymation 3D Map',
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
  | 'academic'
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

/** Somewhere on the map that can be picked, labelled and walked to. */
export type Landmark = {
  id: string
  /** Code on the campus map, where the building has one. */
  code?: string
  name: string
  /** Name of the building in English, as OpenStreetMap or the campus map spells it. For other places, where they are. */
  detail: string
  /** Thai name on the campus map. Kept for reference; the page shows English. */
  localName?: string
  use: LandmarkUse
  /** Footprints in buildings.ts that belong to it. */
  footprints: string[]
  roofColor: string
}

export const CAMPUS_BUILDINGS: Landmark[] = [
  { id: 'arena', name: 'Saithantham Arena', detail: 'Sports and events hall', localName: 'อาคารสายธารธรรม', use: 'arena', footprints: ['b94'], roofColor: '#ecc06a' },
  { id: 'student-development', name: 'Student Development', detail: 'Pantagorn Building', localName: 'อาคารพันธกร', use: 'students', footprints: ['b72'], roofColor: '#b8743f' },
  { id: 'ec', code: 'EC', name: 'Religious Affairs', detail: 'Eksampan Building', localName: 'อาคารเอกสัมพันธ์', use: 'faith', footprints: ['b76'], roofColor: '#64824f' },
  { id: 'pc', code: 'PC', name: 'Graduate and International Studies', detail: 'Pentecost Building', localName: 'อาคารเพ็นเทคอสต์', use: 'graduate', footprints: ['b87'], roofColor: '#e8745f' },
  { id: 'chapel', name: 'Henry R. Luce Chapel', detail: 'University chapel', localName: 'โบสถ์เฮนรี่ ลูซ', use: 'chapel', footprints: ['b68', 'b69'], roofColor: '#d8694a' },
  { id: 'sr', code: 'SR', name: 'Sirindhorn Learning Resource Center', detail: 'University library', localName: 'อาคารศูนย์ทรัพยากรการเรียนรู้สิรินธร', use: 'library', footprints: ['b123', 'b73'], roofColor: '#8465b8' },
  { id: 'vv', code: 'VV', name: 'Information Technology', detail: 'Vivorn Building', localName: 'อาคารวิวรณ์', use: 'computing', footprints: ['b66', 'b67'], roofColor: '#a08142' },
  { id: 'boonnak-shop', name: 'Boonnak Shop', detail: 'Campus shop', localName: 'บุนนาคช็อป', use: 'shop', footprints: ['b56'], roofColor: '#b0763c' },
  { id: 'panyajarn', name: 'Panyajarn', detail: 'Panyajarn Building', localName: 'อาคารปัญญาจารย์', use: 'academic', footprints: ['b49'], roofColor: '#a58a45' },
  { id: 'pg', code: 'PG', name: 'Office of the President', detail: 'Patomgarn Building', localName: 'อาคารปฐมกาล', use: 'president', footprints: ['b58'], roofColor: '#93884a' },
  { id: 'ch', code: 'CH', name: 'Chaloem Prakiat', detail: 'Chaloem Prakiat Building', localName: 'อาคารเฉลิมพระเกียรติ', use: 'hall', footprints: ['b59'], roofColor: '#b9673c' },
  { id: 'cp', code: 'CP', name: 'Science and Technology', detail: 'Chumpon Building', localName: 'อาคารชุมพล', use: 'science', footprints: ['b122'], roofColor: '#b9673c' },
  { id: 'nehemiah', name: 'Nehemiah', detail: 'Nehemiah Building', localName: 'อาคารเนหะมีห์', use: 'hall', footprints: ['b46'], roofColor: '#a98438' },
  { id: 'pt', code: 'PT', name: 'Social Science', detail: 'Pantasanya Building', localName: 'อาคารพันธสัญญา', use: 'society', footprints: ['b45'], roofColor: '#d4453a' },
  { id: 'bb', code: 'BB', name: 'Humanities', detail: 'Benjaban Building', localName: 'อาคารเบญจบรรณ', use: 'humanities', footprints: ['b117'], roofColor: '#d4453a' },
  { id: 'tr', code: 'TR', name: 'Business Administration', detail: 'Trinity Building', localName: 'อาคารทรินิตี้', use: 'business', footprints: ['b114'], roofColor: '#d4453a' },
  // Neither campus map shows this roof, so its colour is a guess.
  { id: 'pv', code: 'PV', name: 'Faculty of Law', detail: 'Puvinichchai (Judges) Building', localName: 'อาคารวินิจฉัย', use: 'law', footprints: ['e1'], roofColor: '#b8743f' },
  { id: 'ps', code: 'PS', name: 'Communication Arts', detail: 'Pragasoke Building', localName: 'อาคารประกาศก', use: 'media', footprints: ['b25'], roofColor: '#ea7250' },
  { id: 'gk', code: 'GK', name: 'Classrooms', detail: 'Gittikoon Building', localName: 'อาคารกิตติคุณ', use: 'classrooms', footprints: ['b18'], roofColor: '#ea7250' },
]

/** Places people walk to that are not campus buildings. Positions from OpenStreetMap. */
export const PLACES: Landmark[] = [
  { id: 'sport-field', name: 'Sport field', detail: 'Track, football pitch and courts', use: 'sport', footprints: [], roofColor: '#d97c4f' },
  { id: 'seven-ptt', name: '7-Eleven', detail: 'PTT station, by the highway', use: 'store', footprints: ['b120'], roofColor: '#2f8a57' },
]

export const LANDMARKS: Landmark[] = [...CAMPUS_BUILDINGS, ...PLACES]

/**
 * The chapel has four gabled arms around its tower. `reach` goes from the middle to the tip of an arm. `turn` is the
 * direction of the arm with the entrance, in degrees clockwise from east. Read off satellite pictures.
 */
export const CHAPEL = { footprint: 'b68', centre: [756, 694] as MapPoint, reach: 45, turn: 150 }

/** The Thai flag, halfway along the bank between the west pond and the avenue. */
export const FLAGPOLE: MapPoint = [600, 852]

/** Standing water. Corners are rounded off when the ground is modelled. */
export const PONDS: { id: string; points: MapPoint[] }[] = [
  { id: 'north-pond', points: [[694, -30], [764, -30], [768, 60], [756, 98], [704, 96], [692, 60]] },
  { id: 'chapel-pond', points: [[815, 604], [848, 594], [878, 628], [884, 664], [862, 698], [828, 711], [813, 690], [819, 645]] },
  { id: 'west-pond', points: [[608, 704], [640, 748], [667, 800], [600, 846], [530, 886], [500, 842], [473, 783], [540, 744]] },
  { id: 'great-lake', points: [[1240, 150], [1290, 100], [1268, 30], [1266, -29], [1283, -62], [1384, -62], [1414, -38], [1436, 14], [1452, 56], [1490, 74], [1540, 110], [1592, 180], [1640, 270], [1690, 380], [1728, 480], [1742, 570], [1728, 640], [1690, 678], [1632, 688], [1582, 655], [1556, 590], [1538, 520], [1490, 470], [1420, 442], [1330, 425], [1255, 370], [1215, 290], [1212, 215]] },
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
}

export const CAR_PARKS: CarPark[] = [
  { id: 'west-car-park', points: [[308, 866], [430, 806], [545, 1008], [390, 1066], [362, 1020]], rowAngle: -23 },
  { id: 'college-car-park', points: [[874, 243], [1040, 238], [1050, 316], [874, 318]], rowAngle: 0 },
  { id: 'south-car-park', points: [[1208, 1252], [1310, 1208], [1424, 1161], [1436, 1268], [1400, 1318], [1320, 1352], [1212, 1376]], rowAngle: 66 },
  { id: 'law-car-park', points: [[2524, 672], [2598, 645], [2630, 701], [2616, 710], [2652, 779], [2676, 764], [2719, 851], [2630, 903], [2586, 833], [2604, 824]], rowAngle: 61 },
]
