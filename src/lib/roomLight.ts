import { SLAB_HEIGHT } from './space'

/*
 * The size of the study around the desk, and how light falls into it. In world units, of 2.75 mm each. The map lies in
 * the middle, north is -z, and the sun stands in the north-east, which is where the windows are.
 */

/** The desk's top, which the slab stands on. */
export const DESK_TOP = -SLAB_HEIGHT
export const DESK = { width: 980, depth: 640, thickness: 16 }

/** Inside of the walls, wide enough for the camera to go all the way round the desk. */
export const ROOM = { x: 1080, z: 1020, floor: -296, ceiling: 800 }

/** Both windows, along the wall they are in: x for the north one, z for the east one. */
export const WINDOWS = {
  north: { from: -150, to: 850 },
  east: { from: -850, to: 100 },
  bottom: 40,
  top: 640,
  columns: 4,
  rows: 2,
}

/** The bulb of the floor lamp, which is on at night. */
export const LAMP = [-930, 210, -560] as const

/** What stands on the floor and shades it, as x, z, half the width and half the depth. */
export const FOOTPRINTS = {
  desk: [0, 0, 470, 300],
  shelf: [-720, -955, 220, 65],
  sofa: [-960, 60, 120, 330],
  dresser: [1010, 520, 70, 260],
  wardrobe: [560, 950, 260, 70],
} as const

const f = (n: number) => n.toFixed(1)
const vec = (numbers: readonly number[]) => `vec${numbers.length}(${numbers.map(f).join(', ')})`
const middle = ({ from, to }: { from: number; to: number }) => f((from + to) / 2)
const half = ({ from, to }: { from: number; to: number }) => f((to - from) / 2)
const height = { from: WINDOWS.bottom, to: WINDOWS.top }

/** The sun through the windows, worked out from their shape, as a shadow map of the whole room would be too coarse. */
export const ROOM_GLSL = /* glsl */ `
// How much of the light from "sun" comes in through a window to reach a spot, from 0 to 1.
float windowLight(vec3 p, vec3 sun) {
  float north = sun.z < -0.001 ? (${f(-ROOM.z)} - p.z) / sun.z : 1e5;
  float east = sun.x > 0.001 ? (${f(ROOM.x)} - p.x) / sun.x : 1e5;
  float far = min(north, east);
  if (far < 0.0 || far > 9e4) return 0.0;
  vec3 at = p + sun * far;
  bool isNorth = north < east;
  vec2 size = vec2(isNorth ? ${half(WINDOWS.north)} : ${half(WINDOWS.east)}, ${half(height)});
  vec2 off = vec2(isNorth ? at.x - ${middle(WINDOWS.north)} : at.z - ${middle(WINDOWS.east)}, at.y - ${middle(height)});
  // The further from the window, the softer its shape.
  float soft = 5.0 + far * 0.016;
  vec2 inside = smoothstep(-soft, soft, size - abs(off));
  vec2 pane = 2.0 * size / vec2(${f(WINDOWS.columns)}, ${f(WINDOWS.rows)});
  vec2 bar = abs(fract((off + size) / pane + 0.5) - 0.5) * pane;
  vec2 glazed = smoothstep(8.0 - soft, 8.0 + soft, bar);
  return inside.x * inside.y * glazed.x * glazed.y;
}
// How much light a box lets by on its way to a spot. Soft where only an edge is in the way.
float pastBox(vec3 p, vec3 sun, vec3 centre, vec3 size) {
  vec3 away = 1.0 / (sun + vec3(0.00001));
  vec3 a = (centre - size - p) * away;
  vec3 b = (centre + size - p) * away;
  vec3 near = min(a, b);
  vec3 far = max(a, b);
  float from = max(max(near.x, near.y), max(near.z, 0.0));
  float to = min(far.x, min(far.y, far.z));
  return 1.0 - smoothstep(0.0, 26.0, to - from);
}
float pastDesk(vec3 p, vec3 sun) {
  float lit = pastBox(p, sun, vec3(0.0, ${f(DESK_TOP - DESK.thickness / 2)}, 0.0), vec3(${f(DESK.width / 2)}, ${f(DESK.thickness)}, ${f(DESK.depth / 2)}));
  lit *= pastBox(p, sun, vec3(-370.0, -165.0, 0.0), vec3(90.0, 105.0, 290.0));
  return lit * pastBox(p, sun, vec3(370.0, -165.0, 0.0), vec3(90.0, 105.0, 290.0));
}
// Warm light of the floor lamp on a surface that faces "way".
vec3 lampLight(vec3 p, vec3 way) {
  vec3 to = ${vec(LAMP)} - p;
  float far = length(to);
  return vec3(1.0, 0.52, 0.20) * (0.35 + 0.65 * max(0.0, dot(way, to / far))) / (1.0 + far * far / 190000.0);
}
`

/** Shade on the floor around what stands on it. */
export const FOOTPRINT_GLSL = /* glsl */ `
float beside(vec2 p, vec4 thing) {
  vec2 off = abs(p - thing.xy) - thing.zw;
  float away = length(max(off, 0.0)) + min(max(off.x, off.y), 0.0);
  return mix(0.42, 1.0, smoothstep(-30.0, 70.0, away));
}
float standingShade(vec2 p) {
  float open = 1.0;
${Object.values(FOOTPRINTS)
  .map((thing) => `  open *= beside(p, ${vec(thing)});`)
  .join('\n')}
  return open;
}
`
