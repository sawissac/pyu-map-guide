import type { LandmarkUse } from '../../data/campus'

/** What a building can be for, in words. The database allows the same list. */
export const USE_NAMES: Record<LandmarkUse, string> = {
  hall: 'Hall',
  classrooms: 'Classrooms',
  office: 'Office',
  president: 'President’s office',
  graduate: 'Graduate studies',
  science: 'Science',
  society: 'Social science',
  humanities: 'Humanities',
  business: 'Business',
  law: 'Law',
  media: 'Communication arts',
  computing: 'Information technology',
  library: 'Library',
  students: 'Student services',
  faith: 'Religious affairs',
  chapel: 'Chapel',
  arena: 'Arena',
  sport: 'Sport',
  store: 'Store',
  shop: 'Shop',
  atm: 'Cash machine',
  stop: 'Bus stop',
  gate: 'Gate',
}
