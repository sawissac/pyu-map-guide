import * as THREE from 'three'
import { clayUniforms } from './clayMaterial'
import { NOISE_GLSL } from './glsl'

/*
 * What is outside the windows of the room: a painted sky with drifting clouds, mountains in the mist and round-topped woods, in
 * the same flat shapes as the grass. It is drawn by direction, so it stays put as the camera turns, and it sinks as the
 * camera climbs. By night the same country lies in moonlight, under stars.
 */

/** Mist at the foot of the hills. Linear light, before the film grade. */
const MIST = {
  day: new THREE.Color().setRGB(0.155, 0.285, 0.225),
  night: new THREE.Color().setRGB(0.016, 0.034, 0.048),
}

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
  vDir = transpose(mat3(viewMatrix)) * (far.xyz / far.w);
  // As far off as can be, behind everything.
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`

const FRAGMENT = /* glsl */ `
varying vec3 vDir;
uniform float uNight;
uniform float uStepTime;
uniform float uBrightness;
// How much of the view the picture takes in, against that it is painted for.
uniform float uWide;
uniform vec3 uSunDir;
uniform vec3 uMistDay;
uniform vec3 uMistNight;
uniform float uGloom;
uniform float uRain;
uniform float uMist;
uniform float uCold;
${NOISE_GLSL}
const float TURN = 6.2831853;
// How far off all of it stands, in world units: well outside the windows.
const float AWAY = 6000.0;

// The same paint by moonlight: far darker, bluer, and with less colour in it.
vec3 lit(vec3 paint) {
  float grey = dot(paint, vec3(0.2126, 0.7152, 0.0722));
  return mix(paint, mix(vec3(grey), paint, 0.55) * vec3(0.095, 0.135, 0.215), uNight);
}
// Which way something stands, all the way round from 0 to TURN.
float bearing(vec2 way) {
  return atan(way.x, -way.y) + TURN * 0.5;
}

// Round tops side by side all the way round, from 0 to 1. A whole number of them, so there is no seam.
float crowns(float around, float count, float seed) {
  float u = around / TURN * count;
  float cell = floor(u);
  float top = 0.0;
  for (int i = -1; i <= 1; i++) {
    float id = mod(cell + float(i), count);
    float size = 0.62 + 0.38 * clayHash(vec3(id, seed, 1.0));
    float middle = cell + float(i) + 0.5 + (clayHash(vec3(id, seed, 2.0)) - 0.5) * 0.5;
    float x = (u - middle) / (0.95 * size);
    top = max(top, sqrt(max(0.0, 1.0 - x * x)) * size);
  }
  return top;
}
// How high a row of hills is each way, from 0 to 1.
float ridge(vec2 way, float rough, float seed) {
  return clayNoise(vec3(way * rough, seed)).x * 0.65 + clayNoise(vec3(way * rough * 2.7, seed + 5.0)).x * 0.35;
}
// Paints a row of hills over what is behind it. "up" is how high one looks over its foot, "patches" from 0 to 1 how light
// it is there, and "mist" how much of it is lost in the mist at its foot.
void hills(inout vec3 color, float up, float high, vec3 low, vec3 light, float patches, float mist) {
  float soft = fwidth(up) + 0.0004;
  float inside = smoothstep(-soft, soft, high - up);
  float share = clamp(up / high, 0.0, 1.0);
  // A few flat tones, lighter towards the top.
  float tone = floor((share * 0.6 + patches * 0.55) * 4.0) / 4.0;
  vec3 paint = lit(mix(low, light, clamp(tone, 0.0, 1.0)));
  paint = mix(paint, mix(uMistDay, uMistNight, uNight), mist * (1.0 - smoothstep(0.0, 0.8, share)));
  color = mix(color, paint, inside);
}

// Stars, one at most in each square of the sky, and the moon where the light comes from, though lower, so that it shows.
vec3 heavens(vec2 way, float around, float up, float scale) {
  float pixel = fwidth(up);
  vec2 at = vec2(around / TURN * 150.0, up * 30.0);
  vec2 square = floor(at);
  vec3 id = vec3(square, 7.0);
  vec2 off = at - square - 0.2 - 0.6 * vec2(clayHash(id), clayHash(id + 11.0));
  float away = length(off * vec2(TURN / 150.0 / scale, 1.0 / 30.0));
  float size = 0.0007 + 0.0012 * pow(clayHash(id + 23.0), 4.0);
  float twinkle = 0.75 + 0.25 * sin(uStepTime * 1.7 + clayHash(id + 31.0) * TURN);
  float star = (1.0 - smoothstep(size, size + pixel * 1.5, away)) * step(0.45, clayHash(id + 43.0)) * twinkle;
  vec3 color = vec3(0.62, 0.74, 0.90) * star * smoothstep(0.03, 0.14, up);

  float side = mod(around - bearing(normalize(uSunDir.xz)) + TURN * 0.5, TURN) - TURN * 0.5;
  float moon = length(vec2(side / scale, up - 0.185));
  color += vec3(0.055, 0.085, 0.130) * exp(-moon * 13.0);
  return mix(color, vec3(0.80, 0.86, 0.84), 1.0 - smoothstep(0.019, 0.019 + pixel * 1.5, moon));
}

// Paints heaped clouds over what is behind them: round puffs that thin out at the foot, "count" of them all the way
// round. "scale" is what heights are divided by, so that the puffs stay round.
vec3 heaped(vec3 color, float around, float up, float scale, float count, float foot, float size, float seed) {
  float cell = floor(around / TURN * count);
  float shape = -1.0;
  float solid = 0.0;
  for (int i = -1; i <= 1; i++) {
    float id = mod(cell + float(i), count);
    float big = size * (0.6 + 0.6 * clayHash(vec3(id, seed, 1.0)));
    float middle = (cell + float(i) + 0.5 + (clayHash(vec3(id, seed, 2.0)) - 0.5) * 0.5) * TURN / count;
    vec2 at = vec2((around - middle) / scale, up - foot - 0.07 * clayHash(vec3(id, seed, 3.0))) / big;
    float puffs = -1.0;
    for (int j = 0; j < 5; j++) {
      float side = float(j) - 2.0;
      float round = 0.052 - 0.010 * abs(side) + 0.014 * clayHash(vec3(id, seed, 4.0 + float(j)));
      vec2 off = at - vec2(side * 0.052, 0.030 - 0.010 * abs(side) + 0.012 * clayHash(vec3(id, seed, 9.0 + float(j))));
      puffs = max(puffs, round - length(off));
    }
    if (puffs > shape) solid = smoothstep(-0.015, 0.045, at.y);
    shape = max(shape, puffs);
  }
  float soft = fwidth(up) + 0.0015;
  // Bright on top and bluish underneath.
  vec3 cloud = mix(vec3(0.42, 0.60, 0.68), vec3(0.78, 0.86, 0.86), smoothstep(0.0, 0.055 * size, up - foot - 0.02));
  return mix(color, lit(cloud), smoothstep(0.0, soft, shape) * solid * 0.92);
}

vec3 nature() {
  vec3 dir = normalize(vDir);
  float slope = dir.y / max(length(dir.xz), 0.001);
  vec2 way = normalize(dir.xz + vec2(0.0001, 0.0));
  float around = bearing(way);
  // All of it is lower for a longer lens, or the hills would fill the picture and leave no sky.
  float scale = uWide * mix(0.55, 1.0, smoothstep(0.45, 0.95, uWide));
  float up = (slope + cameraPosition.y / AWAY) / scale;

  vec3 color = mix(vec3(0.33, 0.54, 0.62), vec3(0.12, 0.36, 0.60), smoothstep(0.05, 0.22, up));
  color = mix(color, vec3(0.07, 0.25, 0.50), smoothstep(0.18, 0.6, up));
  if (uNight > 0.0) {
    vec3 dark = mix(vec3(0.030, 0.056, 0.086), vec3(0.010, 0.021, 0.044), smoothstep(0.05, 0.45, up));
    color = mix(color, dark + heavens(way, around, up, scale), uNight);
  }

  // Long thin clouds high up, then heaped ones that stand behind the mountains.
  float drift = uStepTime * 0.0016;
  vec2 blown = mat2(cos(drift), -sin(drift), sin(drift), cos(drift)) * way;
  float wisp = clayNoise(vec3(blown * 2.2, up * 9.0)).x * 0.6 + clayNoise(vec3(blown * 5.5, up * 22.0 + 3.0)).x * 0.4;
  color = mix(color, lit(vec3(0.80, 0.85, 0.82)), smoothstep(0.56, 0.74, wisp) * smoothstep(0.18, 0.34, up) * 0.55);
  float blownAround = mod(around + drift, TURN);
  color = heaped(color, blownAround, up, scale, 15.0, 0.165, 0.5, 21.0);
  color = heaped(color, blownAround, up, scale, 10.0, 0.085, 0.95, 37.0);

  // One grey blanket on a gloomy day, a little uneven.
  float cover = clayNoise(vec3(blown * 3.1, up * 7.0 + 11.0)).x;
  color = mix(color, lit(mix(vec3(0.46, 0.49, 0.50), vec3(0.28, 0.31, 0.33), uRain) * mix(0.82, 1.18, cover)), uGloom * 0.96);

  float patches = clayNoise(vec3(way * 26.0, up * 60.0)).x;
  hills(color, up, 0.045 + 0.105 * ridge(way, 2.6, 31.0), vec3(0.110, 0.275, 0.360), vec3(0.150, 0.330, 0.400), 0.5, 0.8);
  hills(color, up, 0.030 + 0.075 * ridge(way, 3.4, 47.0), vec3(0.075, 0.215, 0.210), vec3(0.115, 0.285, 0.235), patches, 0.7);
  float wood = 0.020 + 0.052 * ridge(way, 4.4, 59.0);
  hills(color, up, wood + crowns(around, 150.0, 3.0) * 0.010, vec3(0.045, 0.150, 0.090), vec3(0.090, 0.225, 0.105), patches, 0.5);
  float trees = 0.008 + 0.040 * ridge(way, 5.6, 71.0);
  hills(color, up, trees + 0.012 + crowns(around, 113.0, 5.0) * 0.016, vec3(0.035, 0.125, 0.045), vec3(0.075, 0.205, 0.055), patches, 0.3);
  hills(color, up, trees - 0.004 + crowns(around, 83.0, 9.0) * 0.020, vec3(0.055, 0.165, 0.045), vec3(0.125, 0.285, 0.065), patches, 0.2);
  // Duller hills under clouds, lost in the mist, and rain in front of them.
  vec3 veil = lit(mix(vec3(0.46, 0.50, 0.51), vec3(0.31, 0.34, 0.36), uRain));
  color = mix(color, veil, clamp(uGloom * 0.34 + uMist * 0.55 + uCold * 0.12, 0.0, 0.85) * (1.0 - smoothstep(0.10, 0.45, up)));
  if (uRain > 0.0) {
    vec2 sheet = vec2(around * 95.0 + up * 5.0, up * 3.2 + uStepTime * 2.6);
    float strand = clayHash(vec3(floor(sheet.x), 5.0, 1.0));
    float drop = smoothstep(0.72, 1.0, fract(sheet.y + strand * 9.0)) * step(0.45, strand) * smoothstep(0.5, 0.2, abs(fract(sheet.x) - 0.5));
    color += veil * drop * uRain * 0.35;
  }
  return color;
}

void main() {
  gl_FragColor = vec4(nature() * uBrightness, 1.0);
}
`

export function createNatureSky() {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthWrite: false,
    uniforms: {
      uNight: clayUniforms.uNight,
      uStepTime: clayUniforms.uStepTime,
      uBrightness: { value: 1 },
      uWide: { value: 1 },
      uSunDir: clayUniforms.uSunDir,
      uGloom: clayUniforms.uGloom,
      uRain: clayUniforms.uRain,
      uMist: clayUniforms.uMist,
      uCold: clayUniforms.uCold,
      uMistDay: { value: MIST.day },
      uMistNight: { value: MIST.night },
    },
  })
}
