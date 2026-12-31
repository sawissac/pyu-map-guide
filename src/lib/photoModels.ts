import type * as THREE from 'three'
import { ARENA, CANTEEN, CHAPEL, EC, GITTIKOON, GRADUATE, LAW, LIBRARY, LIBRARY_EAST, NEHEMIAH, PANYAJARN, PETE_CAFE, PRAGASOKE, PRESIDENT, STUDENTS } from '../data/campus'
import type { MapPoint } from '../data/types'
import { AMENITY_MODELS, AMENITY_SIGNS } from './amenities'
import { ARENA_SIGNS, arenaTop, createArena } from './arena'
import { BALCONY_MODELS, BALCONY_SIGNS } from './balconyBlocks'
import { CANTEEN_SIGNS, canteenTop, createCanteen } from './canteen'
import { CHAPEL_TOP, createChapel } from './chapel'
import { createEc, ecTop } from './ec'
import type { Sign } from './facade'
import { GITTIKOON_SIGNS, createGittikoon, gittikoonTop } from './gittikoon'
import { HALL_MODELS, HALL_SIGNS } from './halls'
import { GRADUATE_SIGNS, createGraduate, graduateTop } from './graduate'
import { LAW_SIGNS, createLaw, lawTop } from './law'
import { LIBRARY_SIGNS, createLibrary, createLibraryEast, libraryEastTop, libraryTop } from './library'
import { createNehemiah, nehemiahTop } from './nehemiah'
import { PANYAJARN_SIGNS, createPanyajarn, panyajarnTop } from './panyajarn'
import { PETE_CAFE_SIGNS, createPeteCafe, peteCafeTop } from './peteCafe'
import { PRAGASOKE_SIGNS, createPragasoke, pragasokeTop } from './pragasoke'
import { PRESIDENT_SIGNS, createPresident, presidentTop } from './president'
import { STUDENTS_SIGNS, createStudents, studentsTop } from './students'
import { V_COMMUNITY_MODELS, V_COMMUNITY_SIGNS } from './vCommunity'
import { V_RESIDENCE_MODELS, V_RESIDENCE_SIGNS } from './vResidence'
import { VIVORN_MODELS, VIVORN_SIGNS } from './vivorn'

type PhotoModel = {
  /** `id` is what the shader highlights the building by. */
  create: (tiles: THREE.Color, id: number) => THREE.BufferGeometry
  /** Height over a point on the map, in world units. */
  top: (at: MapPoint) => number
}

/** The buildings with a model of their own, made after photographs, by footprint. */
export const PHOTO_MODELS = new Map<string, PhotoModel>([
  [CHAPEL.footprint, { create: createChapel, top: () => CHAPEL_TOP }],
  [ARENA.footprint, { create: createArena, top: arenaTop }],
  [EC.footprint, { create: createEc, top: ecTop }],
  [PANYAJARN.footprint, { create: createPanyajarn, top: panyajarnTop }],
  [NEHEMIAH.footprint, { create: createNehemiah, top: nehemiahTop }],
  ...HALL_MODELS.map(({ footprint, ...model }): [string, PhotoModel] => [footprint, model]),
  ...BALCONY_MODELS.map(({ footprint, ...model }): [string, PhotoModel] => [footprint, model]),
  [PRAGASOKE.footprint, { create: createPragasoke, top: pragasokeTop }],
  [GITTIKOON.footprint, { create: createGittikoon, top: gittikoonTop }],
  [PETE_CAFE.footprint, { create: createPeteCafe, top: peteCafeTop }],
  [CANTEEN.footprint, { create: createCanteen, top: canteenTop }],
  ...V_RESIDENCE_MODELS.map(({ footprint, ...model }): [string, PhotoModel] => [footprint, model]),
  ...V_COMMUNITY_MODELS.map(({ footprint, ...model }): [string, PhotoModel] => [footprint, model]),
  ...AMENITY_MODELS.map(({ footprint, ...model }): [string, PhotoModel] => [footprint, model]),
  ...VIVORN_MODELS.map(({ footprint, ...model }): [string, PhotoModel] => [footprint, model]),
  [LAW.footprint, { create: createLaw, top: lawTop }],
  [LIBRARY.footprint, { create: createLibrary, top: libraryTop }],
  [LIBRARY_EAST.footprint, { create: createLibraryEast, top: libraryEastTop }],
  [GRADUATE.footprint, { create: createGraduate, top: graduateTop }],
  [PRESIDENT.footprint, { create: createPresident, top: presidentTop }],
  [STUDENTS.footprint, { create: createStudents, top: studentsTop }],
])

/** Everything written on them. */
export const SIGNS: Sign[] = [...ARENA_SIGNS, ...LAW_SIGNS, ...LIBRARY_SIGNS, ...GRADUATE_SIGNS, ...PRESIDENT_SIGNS, ...STUDENTS_SIGNS, ...PANYAJARN_SIGNS, ...HALL_SIGNS, ...PRAGASOKE_SIGNS, ...GITTIKOON_SIGNS, ...BALCONY_SIGNS, ...PETE_CAFE_SIGNS, ...CANTEEN_SIGNS, ...V_RESIDENCE_SIGNS, ...V_COMMUNITY_SIGNS, ...VIVORN_SIGNS, ...AMENITY_SIGNS]
