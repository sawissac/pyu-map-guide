/** A mast that serves the campus from somewhere nearby, where it really stands. */
export type Tower = {
  id: string
  /** What it is for, in a word. */
  name: string
  lat: number
  lon: number
}

/*
 * None is mapped on the campus itself, so these are the nearest found each way. All lie off the board, and are shown at
 * its edge. Checked 29 December 2026.
 */
export const TOWERS: Tower[] = [
  // OpenStreetMap node 10767108832: an AIS mast, tagged for mobile phones.
  { id: 'north', name: 'Mobile', lat: 18.81807, lon: 99.02648 },
  // OpenStreetMap node 2095768163: a communication tower, not said to be for phones.
  { id: 'east', name: 'Radio', lat: 18.79935, lon: 99.0429 },
  // Listed on Google Maps as a mobile phone signal tower, by whoever added it.
  { id: 'south', name: 'Mobile', lat: 18.777376, lon: 99.040896 },
]
