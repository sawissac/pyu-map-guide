import { smoothRoads } from '../lib/smoothRoads'
import { ARENA, ARENA_OUTLINE } from './campus'
import { ROADS } from './roads'
import type { MapPoint, Road } from './types'

/** A point of the ring road around the arena, an even oval about its centre. In degrees clockwise from east. */
function onRing(degrees: number): MapPoint {
  const [x, y] = ARENA_OUTLINE.ring
  const a = (degrees * Math.PI) / 180
  return [ARENA.centre[0] + Math.cos(a) * x, ARENA.centre[1] + Math.sin(a) * y]
}

/*
 * Small lanes, parking aisles and footpaths that only the 3D model shows. The flat 2D map and the directions keep to
 * the roads in roads.ts. Centrelines from OpenStreetMap, © OpenStreetMap contributors, in reference pixels.
 */
const TRACED: Road[] = [
  // The cobbled path through the garden of V Community, from its yard to the lake.
  { id: 'v-garden', kind: 'path', width: 6, points: [[1128, -104], [1133, -80], [1150, -58], [1176, -34], [1190, 0], [1190, 36], [1172, 70], [1146, 92]] },
  { id: 'v-garden-lake', kind: 'path', width: 5, points: [[1190, 6], [1212, 2], [1230, 2]] },

  // Around Saithantham Arena.
  { id: 'arena-ring', kind: 'service', width: 8, points: Array.from({ length: 145 }, (_, i) => onRing((i % 144) * 2.5)) },
  { id: 'arena-ring-north', kind: 'service', width: 8, points: [onRing(-45), [780, 208]] },
  { id: 'arena-ring-south', kind: 'service', width: 8, points: [onRing(45), [786, 392]] },
  { id: 'arena-ring-west', kind: 'service', width: 8, points: [[568, 350], [608, 350]] },

  // North of the Pentecost Building.
  { id: 'aisle-west', kind: 'service', width: 8, points: [[892, 328], [873, 328], [872, 278], [869, 249], [856, 231]] },
  { id: 'aisle-north', kind: 'service', width: 8, points: [[856, 231], [815, 165], [812, 151], [811, 129]] },
  { id: 'aisle-east', kind: 'service', width: 8, points: [[1036, 522], [1027, 444], [1026, 328], [1027, 275], [1022, 220], [1009, 192], [988, 178], [812, 151]] },
  { id: 'aisle-cross', kind: 'service', width: 8, points: [[872, 278], [1027, 275]] },

  // Parking east of the science buildings.
  { id: 'east-park-way', kind: 'service', width: 8, points: [[1444, 715], [1433, 749], [1424, 784]] },
  { id: 'east-park-loop', kind: 'service', width: 8, points: [[1433, 749], [1476, 764], [1501, 771], [1518, 779], [1527, 792], [1551, 798], [1617, 817], [1633, 823], [1634, 842], [1632, 859], [1625, 888], [1616, 896], [1599, 892], [1560, 882], [1548, 877]] },
  { id: 'east-park-middle', kind: 'service', width: 8, points: [[1527, 792], [1543, 836], [1544, 847], [1539, 863], [1540, 871], [1548, 877]] },
  { id: 'east-park-aisle', kind: 'service', width: 8, points: [[1543, 836], [1632, 859]] },

  // South, by Gittikoon and Pragasoke.
  { id: 'ps-aisle', kind: 'service', width: 8, points: [[488, 1279], [443, 1443]] },
  { id: 'ps-ring', kind: 'service', width: 8, points: [[488, 1279], [432, 1260], [444, 1215], [579, 1253]] },
  { id: 'gk-aisle-1', kind: 'service', width: 8, points: [[673, 1211], [660, 1226], [651, 1254], [633, 1312]] },
  { id: 'gk-aisle-2', kind: 'service', width: 8, points: [[748, 1314], [707, 1289], [674, 1268], [651, 1254]] },
  { id: 'gk-aisle-3', kind: 'service', width: 8, points: [[748, 1314], [739, 1339], [696, 1328], [657, 1318], [633, 1312], [572, 1296]] },
  { id: 'gk-aisle-4', kind: 'service', width: 8, points: [[707, 1289], [696, 1328]] },
  { id: 'gk-aisle-5', kind: 'service', width: 8, points: [[674, 1268], [657, 1318]] },

  // Footpaths in the middle of the campus.
  { id: 'walk-east-lawn', kind: 'path', width: 6, points: [[1341, 916], [1178, 1002], [1168, 1008]] },
  { id: 'walk-middle', kind: 'path', width: 6, points: [[1154, 767], [1053, 802], [953, 783], [903, 935], [836, 967], [825, 962]] },
  { id: 'walk-library', kind: 'path', width: 6, points: [[1442, 674], [1420, 547], [1402, 461], [1377, 405], [1353, 376], [1329, 358], [1281, 343], [1213, 337], [1139, 331], [1063, 333]] },
  { id: 'walk-chapel', kind: 'path', width: 6, points: [[861, 569], [845, 599], [825, 603], [804, 591], [758, 584], [732, 589], [715, 590], [709, 575], [637, 569], [606, 570]] },
]

/** The lanes with their bends rounded, joined to each other and to the roads. */
export const LANES_3D: Road[] = smoothRoads(TRACED, ROADS)
