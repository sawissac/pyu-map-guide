import * as THREE from 'three'
import { bakedNoise } from './bakedNoise'
import { HANDHELD } from './frameRate'
import { LAWN_GLSL, NOISE_GLSL, SHAFT_GLSL } from './glsl'
import { groundFieldTexture } from './groundField'
import { TILE_COURSE, TILE_PITCH } from './roofGeometry'
import { FOOTPRINT_GLSL, ROOM, ROOM_GLSL } from './roomLight'
import { WORLD_D, WORLD_W } from './space'
import { WATER_GLSL, WATER_PAINT_GLSL } from './waterGlsl'

/** Uniforms every clay surface shares, so one write per frame drives the whole set. */
export const clayUniforms = {
  /** Seconds, quantised to the animation frame rate. */
  uStepTime: { value: 0 },
  /** Direction from the set towards the low sun. */
  uSunDir: { value: new THREE.Vector3(0, 0.3, -1) },
  /** Direction the cloud shadows are cast along. Held still while the sun moves, so they do not crawl over the walls. */
  uShaftDir: { value: new THREE.Vector3(0, 0.3, -1) },
  /** 0 by day, 1 at night, anything between while the theme changes. */
  uNight: { value: 0 },
  /** 1 once the campus has switched the building lights off for the evening, see buildingLights.ts. */
  uLightsOut: { value: 0 },
  uSelected: { value: -1 },
  /** The weather, written by Weather. All 0 on a clear, warm day: how much cloud hides the sun, from 0 to 1. */
  uGloom: { value: 0 },
  /** How hard it rains, and how far that is blown aside. */
  uRain: { value: 0 },
  uSlant: { value: 0 },
  /** How wet the ground and the roofs are. They dry long after the rain. */
  uWet: { value: 0 },
  uCold: { value: 0 },
  uMist: { value: 0 },
  /** How much the lawn has turned as smooth as the grass, from 0 to 1. Only close to the ground. Written by Grass. */
  uGrass: { value: 0 },
  /** How far the tufts themselves have come up, from 0 to 1. */
  uGrassUp: { value: 0 },
  /** Where the grass grows around, as world x and z, and how far from there. */
  uGrassAround: { value: new THREE.Vector3() },
  /** Where the ball sits in the grass, as world x and z, and how much the grass makes room for it, from 0 to 1. */
  uGrassPress: { value: new THREE.Vector3() },
  /** Where the character is, and the radius of the opening in the buildings that hide it, or 0. Written by CameraRig. */
  uOpening: { value: new THREE.Vector4() },
}

/** `sunk` is for what stands in the water, from the lawn's height down. See `VERTEX_SUNK`. */
export type ClayVariant = 'plain' | 'ground' | 'building' | 'wood' | 'grass' | 'room' | 'sunk'

type ClayOptions = {
  variant?: ClayVariant
  color?: THREE.ColorRepresentation
  roughness?: number
  vertexColors?: boolean
  /** Share of its own colour a surface gives off, to hold up in shadow. */
  glow?: number
  /** Strength of thumb dents and fingerprints. */
  dent?: number
  /**
   * Lit like a portrait, whatever the set does: a soft key from 45 degrees up and to the side, teal in the shade,
   * and a glowing rim. For the one thing that should stand out.
   */
  hero?: boolean
  /** Whether it opens up where it comes between the camera and the character. */
  opens?: boolean
}

/** How grainy cast shadows are. 0 is smooth. */
const SHADOW_GRAIN = 0

const VERTEX_HEAD = /* glsl */ `
varying vec3 vClayPos;
#ifdef CLAY_BUILDING
attribute vec4 aWall;
varying vec4 vWall;
#endif
#ifdef CLAY_GRASS
// Where a tuft stands, as world x and z, how far it is turned, and its size.
attribute vec4 aSpot;
// How much light reaches it beside a wall.
attribute float aOpen;
uniform float uStepTime;
uniform float uGrassUp;
uniform vec3 uGrassAround;
uniform vec3 uGrassPress;
${NOISE_GLSL}
${SHAFT_GLSL}
${LAWN_GLSL}
varying vec3 vLawn;
varying float vGrainy;
varying float vShaft;
varying float vAlong;
varying float vOpen;
#endif
`

/** Stands a tuft on its spot, bends it in the wind, and makes room for the ball. */
const VERTEX_GRASS = /* glsl */ `
#ifdef CLAY_GRASS
{
  vAlong = uv.y;
  vOpen = aOpen;
  // Smaller towards the edge of where it grows, so it has no border.
  float away = distance(aSpot.xy, uGrassAround.xy);
  // They do not all come up at the same time.
  float late = fract(sin(dot(aSpot.xy, vec2(12.99, 78.23))) * 437.58) * 0.45;
  float size = aSpot.w * smoothstep(late, late + 0.55, uGrassUp) * (1.0 - smoothstep(uGrassAround.z * 0.7, uGrassAround.z, away));
  float c = cos(aSpot.z);
  float s = sin(aSpot.z);
  vec3 tuft = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c) * size;
  float bend = uv.y * uv.y * size;
  float wind = sin(uStepTime * 1.1 + aSpot.x * 0.42 + aSpot.y * 0.27) + 0.4 * sin(uStepTime * 2.7 + aSpot.x * 1.3 - aSpot.y * 0.9);
  tuft.xz += vec2(0.055, 0.03) * wind * bend;
  // A tuft ducks as a whole, so its leaves keep their round shape, and the ball sits in a soft hollow.
  tuft *= mix(1.0, 0.3, (1.0 - smoothstep(0.2, 1.0, distance(aSpot.xy, uGrassPress.xy))) * uGrassPress.z);
  transformed = vec3(aSpot.x, 0.0, aSpot.y) + tuft;
  // The ball's own shade, as the one on the ground is under the leaves.
  vOpen *= mix(1.0, 0.45, (1.0 - smoothstep(0.1, 0.85, distance(transformed.xz, uGrassPress.xy))) * uGrassPress.z);
}
#endif
`

const VERTEX_BODY = /* glsl */ `
{
  vec4 clayWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  clayWorld = instanceMatrix * clayWorld;
  #endif
  vClayPos = (modelMatrix * clayWorld).xyz;
  #ifdef CLAY_BUILDING
  vWall = aWall;
  #endif
  #ifdef CLAY_GRASS
  // Tufts overlap, so what hardly changes over one is worked out here, and not for each of its pixels.
  vLawn = lawnPaint(aSpot.xy);
  vGrainy = clayGrainy(vClayPos);
  vShaft = shaftMask(vClayPos, 0.0);
  #endif
}
`

/**
 * The water only looks sunk: the ground is flat, and would hide all that is below it. So this takes the depth of the
 * spot where the line of sight comes through the ground, just above it.
 */
const VERTEX_SUNK = /* glsl */ `
#ifdef CLAY_SUNK
{
  vec3 through = mix(cameraPosition, vClayPos, (cameraPosition.y - 0.01) / (cameraPosition.y - vClayPos.y));
  vec4 there = projectionMatrix * viewMatrix * vec4(through, 1.0);
  gl_Position.z = there.z / there.w * gl_Position.w;
}
#endif
`

const FRAGMENT_HEAD = /* glsl */ `
#ifdef CLAY_OPENS
uniform vec4 uOpening;
#endif
const float SHADOW_GRAIN = ${SHADOW_GRAIN.toFixed(3)};
varying vec3 vClayPos;
uniform float uStepTime;
uniform float uSelected;
uniform float uDent;
uniform float uNight;
uniform float uLightsOut;
uniform vec3 uSunDir;
uniform vec2 uWorldSize;
${NOISE_GLSL}
${SHAFT_GLSL}
uniform float uGloom;
uniform float uRain;
uniform float uWet;
uniform float uCold;
float clayOcclusion = 1.0;
vec3 clayGlow = vec3(0.0);
float clayGloss = 0.0;
float clayUneven = 1.0;
float clayWater = 0.0;
vec3 clayRelief = vec3(0.0);
// How much of a light gets past what stands in its way, and the deepest shadow of any light.
float clayLit = 1.0;
float clayShade = 0.0;
float clayGrain = 0.5;
// Grain that sticks to the surface but stays about one pixel large, however far away it is. A pixel's fwidth is 1.4 to 2
// pixels long, or more on a slanted surface, and the size goes in powers of two so that the grain holds still.
float surfaceGrain(vec3 p) {
  float size = exp2(floor(log2(max(length(fwidth(p)), 0.0001))));
  return clayHash(floor(p / size + 0.37));
}
// Lets faint specks of light into a shadow, and frays its edge a little.
float grainyShadow(float lit) {
  float edge = lit * (1.0 - lit) * 4.0;
  float speck = clayGrain * clayGrain * (1.0 - lit) * 0.5;
  return clamp(lit + (speck + (clayGrain - 0.5) * edge) * SHADOW_GRAIN, 0.0, 1.0);
}
#ifdef CLAY_BUILDING
varying vec4 vWall;
const float PITCH = ${TILE_PITCH.toFixed(3)};
const float COURSE = ${TILE_COURSE.toFixed(3)};
// Clay tiles in relief. t.x runs along the eaves, t.y down the slope: a half-round roll, a flat pan, and a step where
// each row ends over the next. The rolls' ends sag a little, which scallops the step.
float tileRelief(vec2 t) {
  float x = (fract(t.x / PITCH) - 0.5) / 0.3;
  float roll = sqrt(max(0.0, 1.0 - x * x));
  float row = fract(t.y / COURSE);
  return roll * 0.17 + row * 0.085;
}
#endif
#if defined(CLAY_WOOD) || defined(CLAY_ROOM)
${ROOM_GLSL}
#endif
#ifdef CLAY_ROOM
${FOOTPRINT_GLSL}
#endif
#if defined(CLAY_WOOD) || defined(CLAY_ROOM)
// Grain of the desk: long rings that swirl around the odd knot.
float woodGrain(vec2 p) {
  float plank = floor(p.y / 62.0);
  vec2 q = vec2(p.x * 0.012 + plank * 7.3, p.y * 0.11);
  float bend = clayValue(vec3(q * vec2(1.0, 0.6), plank + 0.5));
  float rings = 0.5 + 0.5 * sin((q.y + bend * 5.5) * 5.2);
  float fibre = clayValue(vec3(p.x * 0.05, p.y * 1.9, plank));
  return rings * 0.55 + fibre * 0.45;
}
#endif
#ifdef CLAY_GROUND
${LAWN_GLSL}
#endif
#ifdef CLAY_GRASS
varying vec3 vLawn;
varying float vGrainy;
varying float vShaft;
varying float vAlong;
varying float vOpen;
#endif
#if defined(CLAY_GROUND) || defined(CLAY_SUNK)
uniform sampler2D uField;
vec4 readField(vec2 p) { return texture(uField, p / uWorldSize + 0.5); }
#endif
#ifdef CLAY_GROUND
// Rings where drops hit the ground, as a slope. One drop at a time in each square, each at its own time.
vec2 rainRings(vec2 p, float time) {
  vec2 square = floor(p);
  float seed = clayHash(vec3(square, 3.0));
  float beat = time * 1.5 + seed * 7.0;
  float age = fract(beat);
  vec2 spot = vec2(clayHash(vec3(square, floor(beat))), clayHash(vec3(square.yx, floor(beat) + 5.0))) * 0.5 + 0.25;
  vec2 off = p - square - spot;
  float away = length(off);
  float ring = away - age * 0.24;
  return off / max(away, 0.001) * sin(clamp(ring * 42.0, -3.14159, 3.14159)) * (1.0 - age) * (1.0 - smoothstep(0.2, 0.25, away));
}
uniform float uGrass;
// A soft-edged press into the clay: 0 on top, 1 at the bottom of the groove.
float press(float d, float soft) { return 1.0 - smoothstep(-soft, soft * 0.35, d); }
float groundRelief(vec2 p) {
  vec4 f = readField(p);
  float h = 0.0;
  h -= press(f.x, 0.34) * 0.30;
  h -= press(f.y, 0.26) * 0.16;
  h -= press(f.z, 0.40) * 0.30;
  return h;
}
${WATER_GLSL}
#endif
`

const FRAGMENT_COLOR = /* glsl */ `
#ifdef CLAY_OPENS
if (uOpening.w > 0.0) {
  // A round hole in the picture, through everything nearer than the character. Its rim is a fine grain.
  vec3 openWay = uOpening.xyz - cameraPosition;
  float openFar = length(openWay);
  openWay /= openFar;
  vec3 openAt = vClayPos - cameraPosition;
  float openAlong = dot(openAt, openWay);
  float openRadius = uOpening.w * openAlong / openFar;
  float openOff = length(openAt - openWay * openAlong);
  if (openAlong < openFar - 0.2 && openOff < openRadius * (0.93 + 0.07 * clayHash(vec3(floor(gl_FragCoord.xy), 1.0)))) discard;
}
#endif
#ifdef CLAY_SUNK
{
  // Behind the bank on this side.
  vec4 lawn = readField(mix(cameraPosition, vClayPos, cameraPosition.y / (cameraPosition.y - vClayPos.y)).xz);
  if (vClayPos.y < 0.0 && lawn.z > 0.0) discard;
  clayOcclusion *= mix(0.6, 1.0, smoothstep(-0.5, 0.0, vClayPos.y));
}
#endif
{
  #ifdef CLAY_GRASS
  float grainy = vGrainy;
  #else
  float grainy = clayGrainy(vClayPos);
  #endif

  #ifdef CLAY_GROUND
  vec2 gp = vClayPos.xz;
  bool isTop = vClayPos.y > -0.6;
  vec4 fd = readField(gp);
  if (isTop) {
    float foot = max(fwidth(gp.x), fwidth(gp.y));
    float aa = foot * 0.75 + 0.02;
    // Painted like the grass that grows on it, from any height, so that no colour changes as the grass comes and goes.
    vec3 base = lawnPaint(gp);
    // Close to the ground the lawn is as smooth as that grass too.
    clayUneven = mix(1.0, 0.25, uGrass * smoothstep(0.0, 0.3, min(fd.x, min(fd.y, fd.z))));
    vec3 road = vec3(0.440, 0.500, 0.560);
    vec3 lane = vec3(0.560, 0.590, 0.620);

    // A pale squeezed-up lip along every road, so routes read from across the set. Up close grass grows there.
    float lip = 1.0 - smoothstep(0.10, 0.34, min(fd.x, fd.y + 0.10));
    base = mix(base, vec3(0.72, 0.71, 0.66), lip * 0.6 * (1.0 - uGrass));
    base = mix(base, lane, 1.0 - smoothstep(-aa, aa, fd.y));
    base = mix(base, road, 1.0 - smoothstep(-aa, aa, fd.x));
    ${WATER_PAINT_GLSL}
    clayGloss = wet * 0.8;
    clayWater = wet;
    if (uWet > 0.0) {
      // Darker, and roads shine where water stands on them.
      float paved = (1.0 - wet) * (1.0 - smoothstep(-aa, aa, min(fd.x, fd.y)));
      float puddle = smoothstep(0.42, 0.62, clayValue(vec3(gp * 0.7, 13.0)));
      base *= mix(1.0, mix(0.80, mix(0.66, 0.46, puddle), paved), uWet * (1.0 - wet));
      clayGloss = max(clayGloss, uWet * paved * mix(0.35, 0.8, puddle));
      // Too small to see from far off.
      float seen = uRain * (1.0 - smoothstep(0.10, 0.35, fwidth(gp.x) + fwidth(gp.y)));
      if (seen > 0.0) {
        vec2 rings = (rainRings(wp * 0.9, uStepTime) + rainRings(wp * 1.3 + 7.0, uStepTime + 3.0)) * seen * max(wet, paved * puddle);
        clayRelief += vec3(rings.x, 0.0, rings.y) * 0.45;
        // Water has little shine to show them by, so they are painted on it.
        base += vec3(0.060, 0.200, 0.200) * max(rings.x + rings.y, 0.0) * wet;
      }
    }
    diffuseColor.rgb = base;

    // Contact shade where buildings and banks meet the ground.
    clayOcclusion *= mix(0.55, 1.0, smoothstep(-0.1, 1.7, fd.w));
    clayOcclusion *= mix(1.0, 0.86, (1.0 - smoothstep(0.0, 0.30, abs(fd.z))) * (1.0 - wet));
    clayOcclusion *= mix(0.86, 1.0, smoothstep(0.0, 0.22, abs(fd.x)));

    if (shore > 0.0) {
      float e = 0.07;
      vec2 slope = vec2(
        groundRelief(gp + vec2(e, 0.0)) - groundRelief(gp - vec2(e, 0.0)),
        groundRelief(gp + vec2(0.0, e)) - groundRelief(gp - vec2(0.0, e))
      ) / (2.0 * e);
      if (fd.x < 0.0) slope *= 0.6;
      clayRelief += vec3(slope.x, 0.0, slope.y) * 0.8;
    } else {
      vec4 ripple = clayNoise(vec3(wp * 0.9, uStepTime * 0.9 * WATER_PACE));
      clayRelief += vec3(ripple.y, 0.0, ripple.z) * 0.10 * wet;
    }
  } else {
    // Cut face of the slab: hand-rolled layers of clay.
    float wobble = clayValue(vec3(gp * 0.09, 5.0)) * 1.3 + clayValue(vec3(gp * 0.5, 1.0)) * 0.25;
    float depth = -vClayPos.y + wobble - 0.7;
    vec3 turf = vec3(0.150, 0.270, 0.075);
    vec3 loam = vec3(0.330, 0.190, 0.105);
    vec3 rust = vec3(0.520, 0.270, 0.135);
    vec3 sand = vec3(0.620, 0.490, 0.330);
    vec3 layer = mix(turf, loam, smoothstep(0.75, 0.9, depth));
    layer = mix(layer, rust, smoothstep(2.6, 2.75, depth));
    layer = mix(layer, sand, smoothstep(4.6, 4.75, depth));
    diffuseColor.rgb = layer;
    // Water that leaves the map is cut through too: a round bed, darker towards the bottom.
    float bed = -0.5 - 1.2 * sqrt(clamp(-fd.z / 0.9, 0.0, 1.0));
    float stream = (1.0 - smoothstep(-0.02, 0.02, fd.z)) * smoothstep(-0.03, 0.03, vClayPos.y - bed);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.004, 0.170, 0.150), vec3(0.030, 0.290, 0.225), smoothstep(-1.5, -0.6, vClayPos.y)), stream);
    clayGloss = max(clayGloss, 0.8 * stream);
  }
  #endif

  #ifdef CLAY_GRASS
  // One green for the whole tuft, that of the ground it stands on, with a little light on the tips.
  // At the rim of a thin leaf the value between its corners can shoot far past theirs, and colours turn negative by it.
  float tip = clamp(vAlong, 0.0, 1.0);
  tip *= tip;
  diffuseColor.rgb = vLawn * mix(0.94, 1.12, tip);
  // Frost sits on the tips.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.74, 0.68), uCold * mix(0.05, 0.26, tip));
  diffuseColor.rgb *= 1.0 - 0.20 * uWet;
  clayOcclusion *= clamp(vOpen, 0.0, 1.0);
  #endif

  #ifdef CLAY_WOOD
  {
    vec3 face = abs(normalize(cross(dFdx(vClayPos), dFdy(vClayPos))));
    bool onTop = face.y > 0.5;
    // On the desk's sides and drawers the grain runs along as well.
    vec2 wp = onTop ? vClayPos.xz : vec2(face.z > face.x ? vClayPos.x : vClayPos.z, vClayPos.y * 1.7 + 400.0);
    vec3 stain = diffuseColor.rgb;
    float grain = woodGrain(wp);
    float plank = floor(wp.y / 62.0);
    vec3 dark = vec3(0.235, 0.112, 0.048);
    vec3 pale = vec3(0.520, 0.300, 0.145);
    diffuseColor.rgb = stain * mix(dark, pale, 0.18 + grain * 0.72) * mix(0.86, 1.1, clayHash(vec3(plank, 3.0, 8.0)));
    // Joint between two boards.
    float gap = abs(fract(wp.y / 62.0 + 0.5) - 0.5) * 62.0;
    if (onTop) clayOcclusion *= mix(0.42, 1.0, smoothstep(0.1, 0.55 + fwidth(wp.y), gap));
    // The model's own weight on the desk: a soft shade all around its foot.
    vec2 rim = abs(wp) - uWorldSize * 0.5 + 12.0;
    float away = length(max(rim, 0.0)) + min(max(rim.x, rim.y), 0.0) - 12.0;
    if (onTop) clayOcclusion *= mix(0.45, 1.0, smoothstep(-1.0, 15.0, away));
    // Under the top's edge.
    else clayOcclusion *= mix(1.0, 0.5, smoothstep(-70.0, -24.0, vClayPos.y) * step(vClayPos.y, -23.5));
    clayGloss = 0.24;
  }
  #endif

  #ifdef CLAY_ROOM
  {
    float up = vClayPos.y - ${ROOM.floor.toFixed(1)};
    if (up < 1.5) {
      vec2 at = vClayPos.zx + vec2(0.0, 31.0);
      float board = floor(at.y / 62.0);
      float grain = woodGrain(at);
      diffuseColor.rgb = mix(vec3(0.270, 0.140, 0.066), vec3(0.490, 0.300, 0.160), 0.25 + grain * 0.6) * mix(0.82, 1.1, clayHash(vec3(board, 5.0, 2.0)));
      float gap = abs(fract(at.y / 62.0 + 0.5) - 0.5) * 62.0;
      clayOcclusion *= mix(0.55, 1.0, smoothstep(0.2, 1.2 + fwidth(at.y), gap));
      clayGloss = 0.2;
    }
    if (up < 9.0) clayOcclusion *= standingShade(vClayPos.xz);
    // Corners get less light. The nearest surface is most likely the one this is on, so the next one counts.
    vec3 wall = vec3(${ROOM.x.toFixed(1)} - abs(vClayPos.x), min(up, ${(ROOM.ceiling - ROOM.floor).toFixed(1)} - up), ${ROOM.z.toFixed(1)} - abs(vClayPos.z));
    float next = wall.x + wall.y + wall.z - min(wall.x, min(wall.y, wall.z)) - max(wall.x, max(wall.y, wall.z));
    clayOcclusion *= mix(0.62, 1.0, smoothstep(-20.0, 210.0, next));
  }
  #endif

  #ifdef CLAY_BUILDING
  clayOcclusion *= mix(0.62, 1.0, smoothstep(0.0, 1.5, vClayPos.y));
  float isChosen = 1.0 - step(0.5, abs(vWall.w - uSelected));
  if (vWall.x < -1.5 && vWall.x > -2.5) {
    // Roof tiles. vWall.yz points down the slope. Laid flat, without the dents of hand-shaped clay.
    clayUneven = 0.08;
    vec2 down = vWall.yz;
    vec2 across = vec2(-down.y, down.x);
    vec2 t = vec2(dot(vClayPos.xz, across), dot(vClayPos.xz, down));
    float seen = 1.0 - smoothstep(0.22, 0.6, fwidth(t.x) / PITCH + fwidth(t.y) / COURSE * 0.5);
    float x = abs(fract(t.x / PITCH) - 0.5) / 0.3;
    float roll = sqrt(max(0.0, 1.0 - x * x));
    float row = t.y / COURSE;
    // Every tile fired a little differently.
    float fired = clayHash(vec3(floor(t.x / PITCH + 0.2), floor(row), 4.0));
    diffuseColor.rgb *= mix(1.0, mix(0.95, 1.05, fired), seen);
    // Weathering: darker towards each row's foot, with the odd stained patch.
    float stain = clayValue(vClayPos * vec3(0.42, 0.42, 0.42) + 60.0);
    diffuseColor.rgb *= mix(1.03, 0.94, smoothstep(0.45, 0.85, stain));
    // Wet tiles are deeper in colour, and shine.
    diffuseColor.rgb *= 1.0 - 0.24 * uWet;
    clayGloss = 0.42 * uWet;
    // Shade under each overlap and in the gutter beside each roll.
    float lap = smoothstep(0.0, 0.2, fract(row));
    float gutter = smoothstep(0.94, 1.22, x) + (1.0 - smoothstep(0.80, 0.94, x));
    clayOcclusion *= mix(0.94, mix(0.80, 1.0, lap) * mix(0.82, 1.0, clamp(gutter, 0.0, 1.0)), seen);
    // Sandy finish.
    float close = 1.0 - smoothstep(0.02, 0.07, fwidth(t.x));
    diffuseColor.rgb *= 1.0 + (clayHash(floor(vClayPos * 26.0)) - 0.5) * 0.10 * close;
    vec2 e = vec2(0.02, 0.0);
    float du = (tileRelief(t + e) - tileRelief(t - e)) / (2.0 * e.x);
    float dv = (tileRelief(t + e.yx) - tileRelief(t - e.yx)) / (2.0 * e.x);
    clayRelief += (vec3(across.x, 0.0, across.y) * clamp(du, -1.6, 1.6) + vec3(down.x, 0.0, down.y) * clamp(dv, -1.4, 0.5)) * seen * 0.4;
  } else if (vWall.x < -4.5) {
    // A whole window of dark glass. vWall.yz is its own number. Some are lit, few by day.
    clayGloss = 0.75;
    float someone = clayHash(vec3(vWall.yz, 4.0));
    float light = smoothstep(-0.02, 0.02, someone - mix(0.93, mix(0.56, 0.3, isChosen), uNight));
    clayGlow += light * (0.55 + 0.45 * clayHash(vec3(vWall.zy, 9.0))) * vec3(1.0, 0.43, 0.115) * mix(0.55, 1.35, uNight);
  } else if (vWall.x < -3.5) {
    // Curtained glass, lit from inside. Faint by day.
    clayGloss = 0.4;
    clayGlow += diffuseColor.rgb * vec3(1.0, 0.56, 0.22) * mix(0.12, 1.3, uNight) * mix(1.0, 1.25, isChosen);
  } else if (vWall.x < -2.5) {
    // Boards under the eaves, grain along their length.
    diffuseColor.rgb *= mix(0.74, 1.12, clayValue(vClayPos * vec3(0.7, 11.0, 0.7) + 5.0));
  }
  if (vWall.x >= 0.0) {
    vec2 cell = floor(vWall.xy);
    vec2 q = fract(vWall.xy) - vec2(0.5, 0.52);
    vec2 fw = fwidth(vWall.xy) * 0.8 + 0.015;
    vec2 halfSize = vec2(0.29, 0.27);
    vec2 inside = 1.0 - smoothstep(halfSize - fw, halfSize + fw, abs(q));
    float pane = inside.x * inside.y;
    float seed = clayHash(vec3(cell, vWall.z * 7.13));
    float lit = smoothstep(-0.02, 0.02, seed - mix(mix(0.80, 0.42, isChosen), mix(0.52, 0.2, isChosen), uNight));
    float warmth = 0.55 + 0.45 * clayHash(vec3(cell.yx, vWall.z + 2.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.110, 0.170, 0.205), pane);
    clayGlow += pane * lit * warmth * vec3(1.0, 0.43, 0.115) * mix(1.5, 1.9, isChosen) * mix(1.0, 0.8, uNight);
    clayGloss = pane * 0.75;
    // Sill shade, so each window reads as pushed in with a tool.
    clayOcclusion *= 1.0 - 0.35 * inside.x * smoothstep(0.20, 0.30, q.y) * (1.0 - smoothstep(0.30, 0.42, q.y));
  }
  clayGlow *= 1.0 - uLightsOut;
  // With one building picked, the rest go pale so it stands out by its roof.
  float isOther = step(-0.5, uSelected) * (1.0 - isChosen);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.64, 0.63, 0.58), isOther * mix(0.68, 0.45, uNight));
  #endif

  #ifndef CLAY_ROOM
  diffuseColor.rgb *= mix(0.86, 1.12, grainy);
  #endif
  #ifdef CLAY_HERO
  // Richer than the paint as mixed, or so small a thing washes out against the ground.
  diffuseColor.rgb *= 0.72;
  #endif
}
`

const FRAGMENT_NORMAL = /* glsl */ `
{
  #ifdef CLAY_GRASS
  // Lit as the ground is, from either side, so that leaves are flat shapes of colour. Dents would not show on them.
  normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  #elif !defined(CLAY_ROOM)
  vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
  float footprint = length(fwidth(vClayPos));
  float dry = 1.0 - clayGloss;

  // Broad thumb dents, then smaller tool marks.
  // Each octave is sampled on its own rotated grid, or the lattice shows in raking light.
  const mat3 turnA = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.00, 0.48, 0.64, 0.60);
  const mat3 turnB = mat3(0.60, 0.00, 0.80, 0.48, 0.80, -0.36, -0.64, 0.60, 0.48);
  vec3 g = claySlope(turnA * vClayPos * 0.62) * turnA * 0.20;
  g += claySlope(turnB * vClayPos * 1.35) * turnB * 0.13;
  if (footprint < 0.26) g += claySlope(turnA * vClayPos * 3.1) * turnA * 0.17 * (1.0 - smoothstep(0.08, 0.26, footprint));

  #ifndef CLAY_BUILDING
  // Fingerprints: whorled ridges in scattered patches, only when close. On a flat wall they look like ripples.
  float near = 1.0 - smoothstep(0.018, 0.06, footprint);
  if (near > 0.0) {
    vec4 swirl = clayNoise(vClayPos * 0.55 + 21.0);
    float patchMask = smoothstep(0.52, 0.70, clayValue(vClayPos * 0.38 + 40.0));
    float phase = swirl.x * 62.0 + dot(vClayPos, vec3(5.0, 7.0, 4.0));
    g += normalize(swirl.yzw + 0.0001) * cos(phase) * 0.30 * patchMask * near;
  }
  #endif

  g = g * uDent * dry * clayUneven + clayRelief;
  vec3 tangentPart = g - dot(g, worldNormal) * worldNormal;
  // A thin frost on whatever faces the sky, in patches. The model is out in the cold, the desk is not.
  if (uCold > 0.0 && vClayPos.y > -0.6 && all(lessThan(abs(vClayPos.xz), uWorldSize * 0.5))) {
    #if !defined(CLAY_WOOD) && !defined(CLAY_HERO)
    float rime = smoothstep(0.25, 0.75, clayValue(vClayPos * 0.32 + 80.0) * 0.6 + clayValue(vClayPos * 1.9 + 9.0) * 0.4);
    float frost = uCold * smoothstep(0.35, 0.85, worldNormal.y) * mix(0.05, 0.30, rime) * (1.0 - clayWater);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.74, 0.68), frost);
    #endif
  }
  worldNormal = normalize(worldNormal - tangentPart);
  normal = normalize((viewMatrix * vec4(worldNormal, 0.0)).xyz);
  #endif
}
`

/** Shadows on painted grass are as smooth as the paint. */
const FRAGMENT_GRAIN = /* glsl */ `
clayGrain = surfaceGrain(vClayPos);
#ifdef CLAY_GRASS
clayGrain = 0.5;
#endif
#ifdef CLAY_GROUND
clayGrain = mix(clayGrain, 0.5, uGrass);
#endif
`

/** What a surface gives off by itself. */
const FRAGMENT_GLOW = /* glsl */ `
totalEmissiveRadiance += clayGlow;
#if defined(CLAY_WOOD) || defined(CLAY_ROOM)
{
  vec3 way = inverseTransformDirection(normal, viewMatrix);
  #ifdef CLAY_ROOM
  // Daylight that walls and floor throw back at each other, or moonlight, which is hardly any.
  totalEmissiveRadiance += diffuseColor.rgb * clayOcclusion * mix(mix(vec3(0.150, 0.132, 0.108), vec3(0.092, 0.102, 0.110), uGloom), vec3(0.010, 0.014, 0.022), uNight);
  float share = 1.0;
  #else
  // Little of it on the desk, whose light is set for the model. Its sides and drawers get the daylight of the room.
  float share = 0.35;
  totalEmissiveRadiance += diffuseColor.rgb * clayOcclusion * (1.0 - smoothstep(0.3, 0.6, way.y)) * mix(mix(vec3(0.230, 0.200, 0.165), vec3(0.150, 0.160, 0.165), uGloom), vec3(0.012, 0.016, 0.024), uNight);
  #endif
  totalEmissiveRadiance += diffuseColor.rgb * clayOcclusion * lampLight(vClayPos, way) * 1.05 * share * max(uNight, uGloom * 0.22);
}
#endif
#ifdef CLAY_HERO
{
  vec3 toEye = normalize(vViewPosition);
  // Directions as the camera sees them, so the light holds from every side.
  float key = smoothstep(0.1, 0.85, dot(normal, normalize(vec3(-0.6, 0.6, 0.55))));
  // Deeper on the shaded side, so the light has a shape to show, and less of all of it by night.
  float dim = 1.0 - 0.6 * uNight;
  totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.0, 0.012, 0.025), vec3(0.055, 0.06, 0.062), key) * dim;
  float rim = pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 4.0);
  totalEmissiveRadiance += vec3(0.055, 0.1, 0.125) * rim * dim;
}
#endif
`

const FRAGMENT_ROUGHNESS = /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.16, clayGloss);
`

const FRAGMENT_OCCLUSION = /* glsl */ `
reflectedLight.indirectDiffuse *= clayOcclusion * (1.0 + (clayGrain - 0.5) * clayShade * SHADOW_GRAIN);
reflectedLight.directDiffuse *= mix(1.0, clayOcclusion, 0.55);
reflectedLight.indirectSpecular *= clayOcclusion;
// The water is painted. A shine on it would wash the paint out, so only a hint of the sky and the sun is left.
reflectedLight.directSpecular *= mix(1.0, 0.03, clayWater);
reflectedLight.indirectSpecular *= mix(1.0, 0.35, clayWater);
`

/**
 * three's own light loop, with grain in the shadows, and with the low sun broken up by the shaft mask. The sun
 * is recognised by direction, so light order in the scene does not matter.
 */
const LIGHTS_WITH_SHAFTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
  if (dot(directLight.direction, normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)) > 0.98) {
    #ifdef CLAY_WOOD
    directLight.color *= mix(mix(0.30, 0.86, shaftMask(vClayPos, 0.0)), 0.42, uNight * 0.5);
    directLight.color *= mix(mix(0.35, 1.1, windowLight(vClayPos, uSunDir)), 1.0, uNight * 0.7);
    #elif defined(CLAY_ROOM)
    directLight.color *= windowLight(vClayPos, uSunDir) * pastDesk(vClayPos + normalize(uSunDir) * 2.0, uSunDir) * mix(1.5, 0.8, uNight);
    #else
    #ifdef CLAY_GRASS
    float shaft = vShaft;
    #else
    float shaft = shaftMask(vClayPos, 0.0);
    #endif
    // The moon reaches everywhere, so the rays are only a hint on the model at night.
    directLight.color *= mix(mix(0.16, 1.25, shaft), 0.9, uNight * 0.75);
    #endif
  }`,
).replace(
  /directLight\.color \*= (.*getShadow\( directionalShadowMap.*);/,
  `clayLit = $1;
  clayShade = max(clayShade, 1.0 - clayLit);
  directLight.color *= grainyShadow(clayLit);`,
)

export function createClayMaterial({
  variant = 'plain',
  color = '#ffffff',
  roughness = 0.66,
  vertexColors = false,
  dent = 1,
  glow = 0,
  hero = false,
  opens = false,
}: ClayOptions = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, vertexColors })
  material.emissive.set(color).multiplyScalar(glow)
  // Reading its noise from a texture is faster on phones and tablets, whose graphics cards have little power to spare.
  if (HANDHELD) material.defines = { ...material.defines, CLAY_BAKED: '' }
  if (hero) material.defines = { ...material.defines, CLAY_HERO: '' }

  if (opens) material.defines = { ...material.defines, CLAY_OPENS: '' }
  if (variant === 'ground') material.defines = { ...material.defines, CLAY_GROUND: '' }
  if (variant === 'sunk') material.defines = { ...material.defines, CLAY_SUNK: '' }
  if (variant === 'wood') material.defines = { ...material.defines, CLAY_WOOD: '' }
  if (variant === 'room') material.defines = { ...material.defines, CLAY_ROOM: '' }
  if (variant === 'grass') material.defines = { ...material.defines, CLAY_GRASS: '' }
  if (variant === 'building') material.defines = { ...material.defines, CLAY_BUILDING: '' }

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uStepTime: clayUniforms.uStepTime,
      uSelected: clayUniforms.uSelected,
      uSunDir: clayUniforms.uSunDir,
      uShaftDir: clayUniforms.uShaftDir,
      uNight: clayUniforms.uNight,
      uLightsOut: clayUniforms.uLightsOut,
      uGloom: clayUniforms.uGloom,
      uRain: clayUniforms.uRain,
      uWet: clayUniforms.uWet,
      uCold: clayUniforms.uCold,
      uWorldSize: { value: new THREE.Vector2(WORLD_W, WORLD_D) },
      uDent: { value: dent },
    })
    if (HANDHELD) Object.assign(shader.uniforms, bakedNoise())
    if (opens) shader.uniforms.uOpening = clayUniforms.uOpening
    if (variant === 'ground' || variant === 'sunk') shader.uniforms.uField = { value: groundFieldTexture }
    if (variant === 'ground') shader.uniforms.uGrass = clayUniforms.uGrass
    if (variant === 'grass') {
      const { uGrassUp, uGrassAround, uGrassPress } = clayUniforms
      Object.assign(shader.uniforms, { uGrassUp, uGrassAround, uGrassPress })
    }

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_GRASS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_BODY}\n${VERTEX_SUNK}`)

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAGMENT_COLOR}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n${FRAGMENT_ROUGHNESS}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${FRAGMENT_NORMAL}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${FRAGMENT_GLOW}`,
      )
      .replace('#include <lights_fragment_begin>', `${FRAGMENT_GRAIN}\n${LIGHTS_WITH_SHAFTS}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${FRAGMENT_OCCLUSION}`)
  }
  material.customProgramCacheKey = () => `clay-${variant}${hero ? '-hero' : ''}${opens ? '-opens' : ''}`
  return material
}
