/*
 * The pool of light that a street lamp throws on the ground at night. It is a sheet of light over the ground, so what
 * stands in it has to know where it lies.
 */

/** Its width, in world units. */
export const POOL = 6.4
/** Its colour in the middle, and how sharply it fades. */
export const POOL_LIGHT: [number, number, number] = [5, 2.9, 1.25]
export const POOL_SHARP = 1.7
/** How high the sheet lies: on the ground, or on top of the grass while that is out. In GLSL, with `uGrass`. */
export const POOL_LEVEL = '(0.1 + 0.35 * uGrass)'
