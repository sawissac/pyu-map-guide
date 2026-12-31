/**
 * What the counter on screen reads and the scene writes: the frames drawn since the page opened, and the height of the
 * picture in world units, which is how far the map is zoomed. While the polygons show, also how many triangles the last
 * frame had, and in how many draw calls. Shadows are not counted.
 */
export const frameCount = { drawn: 0, span: 0, triangles: 0, draws: 0 }
