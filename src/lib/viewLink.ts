import { createLoader, createSerializer, parseAsBoolean, parseAsString, parseAsStringLiteral, type inferParserType } from 'nuqs'

/*
 * What the address of the map can say about the view, such as `/?place=sr&map=lite`. The map opens as its address says
 * and keeps it up to date after, so that it can be shared at any time. The Links tab of the dashboard builds such
 * addresses. Anything that is left out is as it always is, and what does not make sense is passed over.
 */

export const VIEW = {
  /** Left out for the 3D map. */
  map: parseAsStringLiteral(['3d', '2d', 'lite']),
  /** What is open beside the map. A `place` opens the list of buildings by itself. */
  panel: parseAsStringLiteral(['buildings', 'details', 'directions', 'questions', 'activity', 'news']),
  /** What the camera goes to: a building by the name of its landmark, or a point such as A14. */
  place: parseAsString,
  /** A room to show in the details of the place, such as PC101. */
  room: parseAsString,
  /** The ends of a walk, named as a place is. One of them may be left for the visitor to choose. */
  from: parseAsString,
  to: parseAsString,
  /** The id of a question whose answer shows. */
  question: parseAsString,
  /** For this visit. What the visitor has chosen on an earlier one stays as it is. */
  theme: parseAsStringLiteral(['light', 'dark']),
  season: parseAsStringLiteral(['live', 'winter', 'summer', 'rainy']),
  /** `false` leaves the codes off the buildings. */
  codes: parseAsBoolean,
}

export type ViewLink = inferParserType<typeof VIEW>

/** What the address said when the page was opened. */
export const opened: ViewLink = createLoader(VIEW)(window.location.search)

/** The address of a map that opens like this. */
export const linkTo = createSerializer(VIEW)
