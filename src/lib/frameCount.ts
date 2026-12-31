/**
 * What the counter on screen reads and the scene writes: the frames drawn since the page opened, and the height of the
 * picture in world units, which is how far the map is zoomed. While the polygons show, also how many triangles the last
 * frame had, and in how many draw calls. Shadows are not counted. For the 2D map, how many shapes it is made of, and how
 * many points those have.
 */
export const frameCount = { drawn: 0, span: 0, triangles: 0, draws: 0, shapes: 0, points: 0 }
