import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { clayUniforms } from './clayMaterial'
import type { Zone } from './focusZone'
import { HANDHELD } from './frameRate'
import { NOISE_GLSL, SHAFT_GLSL } from './glsl'
import { ROOM_GLSL } from './roomLight'
import { blurScale, blurWidth, type Lens } from './lens'
import { PLAIN_PRINT, type Print } from './photo'
import { mulberry32 } from './space'

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

/** Distances from the picked house at which things start to go soft, and are fully soft, in world units. */
const ZONE_EDGE = [1, 11]
/** How soft things around the picked house are, as a share of the picture's width the blur is measured by. */
const ZONE_BLUR = 0.016
/**
 * Least blur of a tilted lens while no house is picked, as a share of the same width, for something infinitely far
 * away. The edge of the picture gets about a third. A real lens would blur less and less as the camera backs off.
 */
const TILT_BLUR = 0.04
/** Most blur anything gets, as a share of the same width. */
const MAX_BLUR = 0.02
/** Distance past which there is only the painted country outside the windows, and its share of that blur, or its shapes would be lost. */
const BACKDROP = { from: 2650, blur: 0.4 }

/**
 * Tilted-lens focus. The sharp surface is a plane through the subject that can
 * swing away from the sensor, so sharpness runs in a band across the set.
 */
const FOCUS_GLSL = /* glsl */ `
uniform vec3 uCamPos;
uniform vec3 uFocusPoint;
uniform vec3 uFocusNormal;
uniform float uBlurScale;
uniform float uMaxBlur;
uniform vec2 uZoneCentre;
uniform vec2 uZoneAxis;
uniform vec2 uZoneHalf;
uniform float uZoneBlur;
// Signed blur radius in full-resolution pixels: negative in front, positive behind.
float blurRadius(vec3 world) {
  vec3 ray = world - uCamPos;
  float depth = length(ray);
  vec3 dir = ray / depth;
  float facing = dot(dir, uFocusNormal);
  float focus = dot(uFocusPoint - uCamPos, uFocusNormal) / max(facing, 0.05);
  float c = (depth - focus) / depth * uBlurScale;
  // Hold a small zone truly sharp, then ease into the blur.
  float side = depth < focus ? -1.0 : 1.0;
  c = max(abs(c) - 0.6, 0.0);
  // Away from the picked house, everything goes soft, even at the same distance.
  vec2 off = world.xz - uZoneCentre;
  vec2 beside = max(abs(vec2(dot(off, uZoneAxis), dot(off, vec2(-uZoneAxis.y, uZoneAxis.x)))) - uZoneHalf, 0.0);
  c = side * length(vec2(c, uZoneBlur * smoothstep(${ZONE_EDGE[0].toFixed(1)}, ${ZONE_EDGE[1].toFixed(1)}, length(beside))));
  float most = depth > ${BACKDROP.from.toFixed(1)} ? uMaxBlur * ${BACKDROP.blur.toFixed(2)} : uMaxBlur;
  return clamp(c, -most, most);
}
`

const WORLD_GLSL = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uInvViewProj;
vec3 worldAt(vec2 uv) {
  float d = texture(tDepth, uv).r;
  vec4 p = uInvViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`

const HAZE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uNight;
uniform float uGloom;
uniform float uMist;
uniform float uCold;
${WORLD_GLSL}
${NOISE_GLSL}
${SHAFT_GLSL}
${ROOM_GLSL}
const int STEPS = ${HANDHELD ? 14 : 22};
const int BEAM_STEPS = ${HANDHELD ? 7 : 12};
// Past this far from the middle of the map there is no haze.
const float HAZY = 470.0;
void main() {
  vec3 world = worldAt(vUv);
  vec3 ray = world - uCamPos;
  float hit = length(ray);
  vec3 dir = ray / hit;

  float top = 95.0;
  float t0 = 0.0;
  float t1 = hit;
  if (uCamPos.y > top) t0 = dir.y < -0.001 ? (top - uCamPos.y) / dir.y : hit;
  // No steps are spent on where there is none.
  float middle = -dot(uCamPos, dir);
  float reach = sqrt(max(0.0, HAZY * HAZY - dot(uCamPos, uCamPos) + middle * middle));
  t0 = max(t0, middle - reach);
  t1 = min(t1, middle + reach);
  t0 = min(t0, t1);

  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float dt = (t1 - t0) / float(STEPS);
  float lit = 0.0;
  float veil = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = uCamPos + dir * (t0 + (float(i) + jitter) * dt);
    float around = exp(-dot(p.xz, p.xz) / 34000.0);
    veil += exp(-max(p.y, 0.0) * 0.040) * around * dt;
    // The rays reach higher than the haze itself, up to where they come in.
    lit += exp(-max(p.y, 0.0) * 0.016) * around * shaftMask(p, 0.0) * dt;
  }
  float toSun = dot(dir, uSunDir);
  // Low, so rays show from above too and do not flare when looking into the sun.
  float g = 0.22;
  float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * toSun, 1.5);
  vec3 rays = mix(vec3(3.00, 1.75, 0.74), vec3(1.15, 1.55, 2.15), uNight) * lit * 0.00034 * phase;
  // Sunbeams in the air of the room, from the windows down to the floor.
  float beam = 0.0;
  float stride = min(hit, 2300.0) / float(BEAM_STEPS);
  for (int i = 0; i < BEAM_STEPS; i++) beam += windowLight(uCamPos + dir * (float(i) + jitter) * stride, uSunDir) * stride;
  rays += mix(vec3(1.0, 0.66, 0.34), vec3(0.16, 0.24, 0.38), uNight) * beam * 0.000060 * phase;
  // The low sun of a cold morning is pale.
  rays *= mix(vec3(1.0), vec3(0.42, 0.72, 1.35), uCold * (1.0 - uNight));
  // No sun, no rays.
  rays *= 1.0 - 0.94 * uGloom;
  // What the haze takes from the set it gives back as the light of the sky.
  float clear = exp(-veil * 0.00026 * (1.0 + 7.0 * uMist));
  vec3 daylight = mix(mix(vec3(0.24, 0.27, 0.27), vec3(0.33, 0.38, 0.41), uMist), vec3(0.030, 0.052, 0.080), uNight) * (1.0 - clear);
  gl_FragColor = vec4(rays + daylight, clear);
}
`

/** Half-resolution colour with the signed blur radius in alpha. */
const PREPARE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uTexel;
${WORLD_GLSL}
${FOCUS_GLSL}
void main() {
  vec3 c = vec3(0.0);
  float w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = (vec2(float(i & 1), float(i >> 1)) - 0.5) * uTexel;
    // One broken pixel would spread over a whole disc.
    vec3 s = clamp(texture(tColor, vUv + o).rgb, 0.0, 24.0);
    float k = 1.0 / (1.0 + max(s.r, max(s.g, s.b)));
    c += s * k;
    w += k;
  }
  gl_FragColor = vec4(c / w, blurRadius(worldAt(vUv)));
}
`

/** Single-pass disc gather on a golden-angle spiral. */
const BOKEH_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tPrepared;
uniform vec2 uTexel;
uniform float uMaxBlur;
uniform float uRing;
const float GOLDEN = 2.39996323;
void main() {
  vec4 centre = texture(tPrepared, vUv);
  float own = abs(centre.a) * 0.5;
  vec3 sum = centre.rgb;
  float total = 1.0;
  float widest = own;
  float radius = uRing;
  float limit = uMaxBlur * 0.5;
  float angle = 0.0;
  for (int i = 0; i < 280; i++) {
    if (radius >= limit) break;
    vec2 at = vUv + vec2(cos(angle), sin(angle)) * uTexel * radius;
    vec4 s = texture(tPrepared, at);
    float size = abs(s.a) * 0.5;
    if (s.a > centre.a) size = clamp(size, 0.0, own * 2.0);
    float reach = smoothstep(radius - 0.75, radius + 0.75, size);
    sum += mix(sum / total, s.rgb, reach);
    total += 1.0;
    widest = max(widest, reach * size);
    angle += GOLDEN;
    radius += uRing / radius;
  }
  gl_FragColor = vec4(sum / total, widest * 2.0);
}
`

/** Sharp + blurred + haze, with a shutter-length smear while the camera moves. */
const COMPOSE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tBokeh;
uniform sampler2D tHaze;
uniform float uAir;
uniform vec2 uTexel;
uniform mat4 uPrevViewProj;
uniform float uShutter;
${WORLD_GLSL}
${FOCUS_GLSL}
vec3 frame(vec2 uv, float blur) {
  vec4 soft = texture(tBokeh, uv);
  vec3 sharp = texture(tColor, uv).rgb;
  return mix(sharp, soft.rgb, smoothstep(0.7, 2.6, max(blur, soft.a)));
}
void main() {
  vec3 world = worldAt(vUv);
  float blur = abs(blurRadius(world));
  vec3 color = frame(vUv, blur);

  if (uShutter > 0.0) {
    vec4 prev = uPrevViewProj * vec4(world, 1.0);
    vec2 velocity = (vUv - (prev.xy / prev.w * 0.5 + 0.5)) * uShutter;
    float px = length(velocity / uTexel);
    if (px > 1.0) {
      velocity *= min(1.0, 48.0 / px);
      for (int i = 1; i < 8; i++) color += frame(vUv + velocity * (float(i) / 7.0 - 0.5), blur);
      color /= 8.0;
    }
  }

  vec4 haze = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0) * uTexel * 2.6;
    haze += texture(tHaze, vUv + o) * 0.25;
  }
  gl_FragColor = vec4(mix(color, color * haze.a + haze.rgb, uAir), 1.0);
}
`

const DOWN_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uTexel;
void main() {
  vec4 sum = texture(tInput, vUv) * 4.0;
  sum += texture(tInput, vUv + uTexel * vec2(-1.0, -1.0));
  sum += texture(tInput, vUv + uTexel * vec2(1.0, -1.0));
  sum += texture(tInput, vUv + uTexel * vec2(-1.0, 1.0));
  sum += texture(tInput, vUv + uTexel * vec2(1.0, 1.0));
  gl_FragColor = min(sum / 8.0, vec4(16.0));
}
`

const UP_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec4 sum = vec4(0.0);
  sum += texture(tInput, vUv + uTexel * vec2(-1.0, 0.0));
  sum += texture(tInput, vUv + uTexel * vec2(1.0, 0.0));
  sum += texture(tInput, vUv + uTexel * vec2(0.0, -1.0));
  sum += texture(tInput, vUv + uTexel * vec2(0.0, 1.0));
  sum += texture(tInput, vUv + uTexel * vec2(-0.5, -0.5)) * 2.0;
  sum += texture(tInput, vUv + uTexel * vec2(0.5, -0.5)) * 2.0;
  sum += texture(tInput, vUv + uTexel * vec2(-0.5, 0.5)) * 2.0;
  sum += texture(tInput, vUv + uTexel * vec2(0.5, 0.5)) * 2.0;
  gl_FragColor = vec4(sum.rgb / 12.0 * uGain, 1.0);
}
`

const GRADE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tFrame;
uniform sampler2D tGlow;
uniform vec2 uResolution;
uniform float uDiffusion;
uniform float uExposure;
uniform float uGrain;
uniform float uNight;
uniform float uPlain;
uniform float uGloom;
uniform float uCold;
uniform float uRain;
uniform float uMist;
// What photo mode sets.
uniform float uLight;
uniform float uSaturation;
uniform float uContrast;
uniform float uWarmth;
uniform float uFade;
uniform vec3 uTone;
uniform vec3 uShadows;
uniform vec3 uLights;
uniform float uVignette;
// The part of the picture that is kept: its corner, and its size.
uniform vec4 uKept;
uniform float uGrainSize;
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// One film look: how much colour is left, a tint for the shadows and one for the lights, how much the darks are lifted
// to a haze of their own colour, and how strong the contrast is. Lamps and red roofs keep more of their colour.
vec3 look(vec3 color, float colour, vec3 shadows, vec3 lights, vec3 lift, float contrast) {
  float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float warm = smoothstep(0.02, 0.25, color.r - color.b);
  color = mix(vec3(grey), color, mix(colour, min(1.0, colour + 0.22), warm));
  color *= mix(shadows, lights, smoothstep(0.02, 0.50, grey));
  // Around the middle grey, so the picture gets no brighter or darker by it.
  color = 0.18 * pow(max(color, 0.0) / 0.18, vec3(contrast));
  return color + lift * (1.0 - smoothstep(0.0, 0.6, grey));
}
// Each weather has a look of its own. A sunny day is left as it is.
vec3 weathered(vec3 color) {
  // Nights are dark enough, and blue already.
  float day = 1.0 - 0.6 * uNight;
  // Clouds: silver, soft and quiet.
  if (uGloom > 0.0) color = mix(color, look(color, 0.74, vec3(0.96, 1.00, 1.08), vec3(1.05, 1.06, 1.07), vec3(0.006, 0.008, 0.011), 0.94), uGloom * day);
  // Rain: teal shadows under pewter light. In a storm they turn to deep indigo, and the light goes.
  if (uRain > 0.0) {
    float storm = smoothstep(0.8, 1.0, uRain);
    vec3 shadows = mix(vec3(0.74, 0.98, 1.12), vec3(0.70, 0.82, 1.06), storm);
    vec3 lights = mix(vec3(0.90, 0.99, 1.04), vec3(0.80, 0.89, 0.96), storm);
    color = mix(color, look(color, mix(0.88, 0.78, storm), shadows, lights, vec3(0.000, 0.004, 0.007), mix(1.08, 1.16, storm)), min(1.0, uRain * 1.25) * day);
  }
  // Winter: pale and blue, with clear light.
  if (uCold > 0.0) color = mix(color, look(color, 0.70, vec3(0.86, 0.99, 1.22), vec3(0.97, 1.03, 1.12), vec3(0.004, 0.009, 0.018), 1.0), uCold * day);
  // Fog, without the rain or the cold that bring a little of it along: bright pearl, with soft blacks.
  float fog = max(0.0, uMist - 0.4) / 0.6;
  if (fog > 0.0) color = mix(color, look(color, 0.76, vec3(1.04, 1.08, 1.12), vec3(1.14, 1.15, 1.15), vec3(0.010, 0.012, 0.014), 0.97), fog * day);
  return color;
}
vec3 filmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec3 color = texture(tFrame, vUv).rgb;
  vec3 glow = texture(tGlow, vUv).rgb / 5.0; // five stacked blur levels
  // Soft-focus filter: part of the light is scattered, none is added.
  color = mix(color, glow, uDiffusion * 0.42);
  // Halation: bright edges bleed warm into the film base.
  color += max(glow - 2.8, 0.0) * vec3(0.30, 0.10, 0.03) * (0.4 + uDiffusion);

  color = filmic(color * uExposure * uLight);

  // The middle tones are opened up, so what lies in the shade keeps its colour.
  color = pow(color, vec3(mix(0.88, 0.92, uNight)));

  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  // Muted colours gain the most, and strong ones, such as the roofs, are left as they are.
  float most = max(color.r, max(color.g, color.b));
  float strong = (most - min(color.r, min(color.g, color.b))) / max(most, 0.001);
  float gain = mix(mix(1.22, 1.16, uNight), 0.95, strong);
  // Pale walls in the shade would turn orange, so they are calmed instead.
  float dingy = smoothstep(0.0, 0.03, color.r - color.g) * (1.0 - smoothstep(0.12, 0.45, luma)) * (1.0 - smoothstep(0.55, 0.8, strong));
  color = max(mix(vec3(luma), color, mix(gain, 0.62, dingy)), 0.0);
  // Sunlit lawns and trees lose the yellow that turns them olive.
  float leafy = smoothstep(-0.03, 0.07, color.g - color.r) * smoothstep(0.0, 0.06, color.g - color.b) * (1.0 - uNight);
  color *= mix(vec3(1.0), vec3(0.84, 0.97, 1.0), leafy);
  color.b += 0.09 * leafy * color.g;
  // Blue in the shadows against gold in the light: the sun by day, lamps by night. White stays nearly white by day.
  vec3 cool = mix(vec3(0.90, 0.98, 1.10), vec3(0.80, 0.94, 1.18), uNight);
  vec3 warm = mix(vec3(1.03, 1.00, 0.97), vec3(1.10, 1.00, 0.85), uNight);
  color *= mix(cool, warm, smoothstep(0.03, 0.62, luma));
  color = mix(color, color * color * (3.0 - 2.0 * color), 0.46);
  color = weathered(color);
  color = mix(color, clamp(texture(tFrame, vUv).rgb * uLight, 0.0, 1.0), uPlain);

  vec3 srgb = mix(1.055 * pow(max(color, 0.0), vec3(1.0 / 2.4)) - 0.055, color * 12.92, step(color, vec3(0.0031308)));

  float grey = dot(srgb, vec3(0.299, 0.587, 0.114));
  srgb = mix(grey * uTone, srgb, uSaturation);
  srgb = (srgb - 0.5) * uContrast + 0.5;
  srgb *= 1.0 + vec3(0.13, 0.015, -0.17) * uWarmth;
  srgb += mix(uShadows, uLights, smoothstep(0.1, 0.8, grey));
  srgb = mix(srgb, vec3(0.78, 0.75, 0.72), uFade);
  vec2 off = (vUv - uKept.xy) / uKept.zw * 2.0 - 1.0;
  srgb *= 1.0 - uVignette * 0.85 * smoothstep(0.25, 1.9, dot(off, off));

  // Held still, so surfaces do not seem to crawl.
  vec2 speck = floor(gl_FragCoord.xy / uGrainSize);
  float n = hash(speck + 57.0) + hash(speck.yx + 131.0) - 1.0;
  srgb += n * uGrain * (1.0 - 0.6 * luma);
  gl_FragColor = vec4(srgb, 1.0);
}
`

/** How deep the picture is at one spot, spread over three bytes. */
const DEPTH_FRAGMENT = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uAt;
void main() {
  vec3 bytes = fract(min(texture(tDepth, uAt).r, 0.9999999) * vec3(1.0, 255.0, 65025.0));
  bytes.xy -= bytes.yz / 255.0;
  gl_FragColor = vec4(bytes, 1.0);
}
`

const DUST_VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uPixels;
uniform float uNight;
uniform float uCold;
varying float vAlpha;
varying float vDepth;
${FOCUS_GLSL}
${NOISE_GLSL}
${SHAFT_GLSL}
void main() {
  vec3 p = position;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float core = (0.10 + aSeed.w * 0.16) * uPixels / -mv.z;
  float blur = abs(blurRadius(p));
  float size = max(core + blur * 1.1, 1.4);
  gl_PointSize = size;
  float edge = smoothstep(0.0, 6.0, p.y) * (1.0 - smoothstep(34.0, 46.0, p.y));
  vAlpha = min(1.0, (core * core + 0.7) / (size * size) * 2.4) * mix(shaftMask(p, 0.0), 1.0, uCold) * edge * (1.0 - 0.65 * uNight);
  vDepth = gl_Position.z / gl_Position.w * 0.5 + 0.5;
}
`

const DUST_FRAGMENT = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uShown;
uniform float uCold;
varying float vAlpha;
varying float vDepth;
void main() {
  if (texture(tDepth, gl_FragCoord.xy / uResolution).r < vDepth) discard;
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float disc = 1.0 - smoothstep(0.72, 1.0, r);
  gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.28), vec3(0.62, 0.76, 0.92), uCold) * 1.5 * disc * vAlpha * uShown, 1.0);
}
`

const DUST_COUNT = 420
/** Height the dust rises before it starts again from below, in world units. */
const DUST_RISE = 44
/** Room for the size of a speck at the edge of the picture, in world units. */
const DUST_MARGIN = 1
const GLOW_LEVELS = 5

function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: QUAD_VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    ...extra,
  })
}

export type FrameSettings = {
  lens: Lens
  /** Point the lens is focused on. */
  focus: THREE.Vector3
  /** Ground that stays sharp while the rest goes soft, and how much that counts, from 0 to 1. */
  zone: Zone | null
  zoneStrength: number
  /** Scales the blur of the lens, from 0 to 1. */
  lensBlur: number
  /** Leaves out the motion blur and most of the lens blur's samples, for a handheld that is being dragged. */
  light: boolean
  /** Seconds since the last rendered frame. */
  delta: number
  /** Animation clock, in steps. */
  time: number
  /**
   * How much the picture is printed as it is, from 0 to 1: no dust floating over the set, no haze or sun's rays, and no
   * film grade, so that the colours of a drawing come through true.
   */
  plain: number
  /** What photo mode makes of it. Left out, the lens alone counts. */
  print?: Print
  /** The part of the view that photo mode keeps, in shares of it from the bottom left: a corner, then the size. */
  kept?: THREE.Vector4
}

/** A picture to be taken: a part of the view, in CSS pixels from the top left, and its longer side in pixels. */
type Exposure = {
  view: { width: number; height: number }
  frame: { x: number; y: number; width: number; height: number }
  longSide: number
}

/** The whole picture. */
const ALL = new THREE.Vector4(0, 0, 1, 1)
/** Samples of the blur: for each frame, for one while a handheld is dragged, and for a picture that is kept. */
const BLUR_SAMPLES = { frame: 78, light: 30, kept: 260 }

/** Renders the set through a simulated tilt lens, haze and film grade. */
export class CinemaPipeline {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene: THREE.WebGLRenderTarget
  private readonly haze: THREE.WebGLRenderTarget
  private readonly prepared: THREE.WebGLRenderTarget
  private readonly bokeh: THREE.WebGLRenderTarget
  private readonly composed: THREE.WebGLRenderTarget
  private readonly glow: THREE.WebGLRenderTarget[] = []
  private readonly quad = new FullScreenQuad()

  private readonly dust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly dustScene = new THREE.Scene()
  /** Where each speck starts from, before it drifts. */
  private readonly dustStart = new Float32Array(DUST_COUNT * 3)
  private readonly frustum = new THREE.Frustum()
  private readonly speck = new THREE.Vector3()
  private readonly house = new THREE.Vector3()

  private readonly invViewProj = new THREE.Matrix4()
  private readonly viewProj = new THREE.Matrix4()
  private readonly prevViewProj = new THREE.Matrix4()
  /** How far the dust has risen, in seconds of rising. In the cold it sinks instead, like the first few flakes of snow. */
  private risen = 0
  private driftedAt = 0
  private hasPrevious = false
  private width = 1
  private height = 1
  private pixelRatio = 1
  /** What setSize was last given. */
  private sized: [number, number, number] = [1, 1, 1]
  /** While a picture is taken: the size the whole view would have beside it, and how much finer than the screen it is. */
  private taking: { width: number; height: number; finer: number } | null = null

  private readonly shared = {
    tDepth: { value: null as THREE.Texture | null },
    uInvViewProj: { value: this.invViewProj },
    uCamPos: { value: new THREE.Vector3() },
    uFocusPoint: { value: new THREE.Vector3() },
    uFocusNormal: { value: new THREE.Vector3() },
    uBlurScale: { value: 0 },
    uMaxBlur: { value: 0 },
    uZoneCentre: { value: new THREE.Vector2() },
    uZoneAxis: { value: new THREE.Vector2(1, 0) },
    uZoneHalf: { value: new THREE.Vector2() },
    uZoneBlur: { value: 0 },
    uSunDir: clayUniforms.uSunDir,
    uTexel: { value: new THREE.Vector2() },
    uHalfTexel: { value: new THREE.Vector2() },
    uResolution: { value: new THREE.Vector2() },
  }

  private readonly hazePass: THREE.ShaderMaterial
  private readonly preparePass: THREE.ShaderMaterial
  private readonly bokehPass: THREE.ShaderMaterial
  private readonly composePass: THREE.ShaderMaterial
  private readonly downPass: THREE.ShaderMaterial
  private readonly upPass: THREE.ShaderMaterial
  private readonly gradePass: THREE.ShaderMaterial
  private readonly depthPass: THREE.ShaderMaterial
  private readonly probe = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false } as const
    this.scene = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 4,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    })
    this.haze = new THREE.WebGLRenderTarget(1, 1, hdr)
    this.prepared = new THREE.WebGLRenderTarget(1, 1, hdr)
    this.bokeh = new THREE.WebGLRenderTarget(1, 1, hdr)
    this.composed = new THREE.WebGLRenderTarget(1, 1, hdr)
    for (let i = 0; i < GLOW_LEVELS; i++) this.glow.push(new THREE.WebGLRenderTarget(1, 1, hdr))

    const s = this.shared
    s.tDepth.value = this.scene.depthTexture
    const world = { tDepth: s.tDepth, uInvViewProj: s.uInvViewProj }
    const focus = {
      uCamPos: s.uCamPos,
      uFocusPoint: s.uFocusPoint,
      uFocusNormal: s.uFocusNormal,
      uBlurScale: s.uBlurScale,
      uMaxBlur: s.uMaxBlur,
      uZoneCentre: s.uZoneCentre,
      uZoneAxis: s.uZoneAxis,
      uZoneHalf: s.uZoneHalf,
      uZoneBlur: s.uZoneBlur,
    }

    this.hazePass = pass(HAZE_FRAGMENT, {
      ...world,
      uCamPos: s.uCamPos,
      uSunDir: s.uSunDir,
      uShaftDir: clayUniforms.uShaftDir,
      uNight: clayUniforms.uNight,
      uGloom: clayUniforms.uGloom,
      uMist: clayUniforms.uMist,
      uCold: clayUniforms.uCold,
    })
    this.preparePass = pass(PREPARE_FRAGMENT, {
      ...world,
      ...focus,
      tColor: { value: this.scene.texture },
      uTexel: s.uTexel,
    })
    this.bokehPass = pass(BOKEH_FRAGMENT, {
      tPrepared: { value: this.prepared.texture },
      uTexel: s.uHalfTexel,
      uMaxBlur: s.uMaxBlur,
      uRing: { value: 1 },
    })
    this.composePass = pass(COMPOSE_FRAGMENT, {
      ...world,
      ...focus,
      tColor: { value: this.scene.texture },
      tBokeh: { value: this.bokeh.texture },
      tHaze: { value: this.haze.texture },
      uAir: { value: 1 },
      uTexel: s.uTexel,
      uPrevViewProj: { value: this.prevViewProj },
      uShutter: { value: 0 },
    })
    this.downPass = pass(DOWN_FRAGMENT, {
      tInput: { value: null },
      uTexel: { value: new THREE.Vector2() },
    })
    this.upPass = pass(
      UP_FRAGMENT,
      { tInput: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } },
      { blending: THREE.AdditiveBlending, transparent: true },
    )
    this.gradePass = pass(GRADE_FRAGMENT, {
      tFrame: { value: this.composed.texture },
      tGlow: { value: this.glow[0].texture },
      uResolution: s.uResolution,
      uDiffusion: { value: 0 },
      uExposure: { value: 1 },
      uNight: clayUniforms.uNight,
      uGloom: clayUniforms.uGloom,
      uCold: clayUniforms.uCold,
      uRain: clayUniforms.uRain,
      uMist: clayUniforms.uMist,
      uGrain: { value: 0 },
      uPlain: { value: 0 },
      uLight: { value: 1 },
      uSaturation: { value: 1 },
      uContrast: { value: 1 },
      uWarmth: { value: 0 },
      uFade: { value: 0 },
      uTone: { value: new THREE.Vector3(1, 1, 1) },
      uShadows: { value: new THREE.Vector3() },
      uLights: { value: new THREE.Vector3() },
      uVignette: { value: 0 },
      uKept: { value: new THREE.Vector4(0, 0, 1, 1) },
      uGrainSize: { value: 1 },
    })
    this.depthPass = pass(DEPTH_FRAGMENT, { tDepth: s.tDepth, uAt: { value: new THREE.Vector2() } })

    const random = mulberry32(4242)
    const seed = new Float32Array(DUST_COUNT * 4)
    for (let i = 0; i < DUST_COUNT; i++) {
      this.dustStart.set([(random() - 0.5) * 210, random() * DUST_RISE, (random() - 0.5) * 170], i * 3)
      seed.set([random(), random(), random(), random() ** 3], i * 4)
    }
    const dustGeometry = new THREE.BufferGeometry()
    const position = new THREE.BufferAttribute(new Float32Array(DUST_COUNT * 3), 3)
    const shown = new THREE.BufferAttribute(new Uint16Array(DUST_COUNT), 1)
    dustGeometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage))
    dustGeometry.setIndex(shown.setUsage(THREE.DynamicDrawUsage))
    dustGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    this.dust = new THREE.Points(
      dustGeometry,
      new THREE.ShaderMaterial({
        vertexShader: DUST_VERTEX,
        fragmentShader: DUST_FRAGMENT,
        uniforms: {
          ...focus,
          tDepth: s.tDepth,
          uShaftDir: clayUniforms.uShaftDir,
          uNight: clayUniforms.uNight,
          uCold: clayUniforms.uCold,
          uResolution: s.uResolution,
          uPixels: { value: 1 },
          uShown: { value: 1 },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.dust.frustumCulled = false
    this.dustScene.add(this.dust)
  }

  setSize(cssWidth: number, cssHeight: number, pixelRatio: number) {
    this.sized = [cssWidth, cssHeight, pixelRatio]
    this.pixelRatio = pixelRatio
    this.width = Math.max(2, Math.floor(cssWidth * pixelRatio))
    this.height = Math.max(2, Math.floor(cssHeight * pixelRatio))
    const halfW = Math.max(1, this.width >> 1)
    const halfH = Math.max(1, this.height >> 1)
    this.scene.setSize(this.width, this.height)
    this.composed.setSize(this.width, this.height)
    this.haze.setSize(halfW, halfH)
    this.prepared.setSize(halfW, halfH)
    this.bokeh.setSize(halfW, halfH)
    this.glow.forEach((target, i) => {
      target.setSize(Math.max(1, this.width >> (i + 1)), Math.max(1, this.height >> (i + 1)))
    })
    this.shared.uTexel.value.set(1 / this.width, 1 / this.height)
    this.shared.uHalfTexel.value.set(1 / halfW, 1 / halfH)
    this.shared.uResolution.value.set(this.width, this.height)
    this.hasPrevious = false
  }

  /** Draws a frame on the canvas, or on `sheet`. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, settings: FrameSettings, sheet: THREE.WebGLRenderTarget | null = null) {
    const { lens, focus, zone, zoneStrength, lensBlur, delta, time, light, plain, print = PLAIN_PRINT, kept = ALL } = settings
    const { renderer, shared, taking } = this
    /** Size of the whole view. A picture that is taken may be a part of it, and must look the same. */
    const whole = taking ?? { width: this.width, height: this.height }

    camera.updateMatrixWorld()
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.invViewProj.copy(this.viewProj).invert()
    shared.uCamPos.value.setFromMatrixPosition(camera.matrixWorld)
    const sharp = shared.uFocusPoint.value.copy(focus)
    // Focus on the picked house, not on the point beside it, so it stays sharp when the map is turned or moved.
    if (zone) sharp.lerp(this.house.set(zone.centre.x, focus.y, zone.centre.y), zoneStrength)

    // Swing the focal plane from "facing the lens" towards "standing upright".
    const forward = camera.getWorldDirection(new THREE.Vector3())
    const upright = new THREE.Vector3(forward.x, 0, forward.z)
    if (upright.lengthSq() < 1e-4) upright.copy(forward)
    shared.uFocusNormal.value.copy(forward).lerp(upright.normalize(), lens.tilt).normalize()

    const distance = shared.uCamPos.value.distanceTo(sharp)
    const across = blurWidth(whole.width, whole.height)
    const tiltBlur = across * TILT_BLUR * lens.tilt * (1 - zoneStrength)
    shared.uBlurScale.value = Math.max(blurScale(lens, distance, across) * lensBlur, tiltBlur)
    shared.uMaxBlur.value = Math.min(17 * this.pixelRatio, across * MAX_BLUR)
    shared.uZoneBlur.value = zone ? across * ZONE_BLUR * zoneStrength : 0
    if (zone) {
      shared.uZoneCentre.value.copy(zone.centre)
      shared.uZoneAxis.value.copy(zone.axis)
      shared.uZoneHalf.value.copy(zone.half)
    }
    if (print.blur) {
      shared.uBlurScale.value = across * print.blur.lens
      shared.uMaxBlur.value = across * print.blur.most
      shared.uZoneBlur.value = zone ? across * print.blur.zone : 0
    }
    // Ring spacing that spends the whole sample budget on the current disc size.
    const reach = shared.uMaxBlur.value * 0.5
    this.bokehPass.uniforms.uRing.value = Math.max(0.6, (reach * reach) / (2 * BLUR_SAMPLES[taking ? 'kept' : light ? 'light' : 'frame']))

    this.composePass.uniforms.uShutter.value =
      !light && this.hasPrevious && delta > 0 && delta < 0.06 ? Math.min(1, lens.shutter / delta) : 0
    this.gradePass.uniforms.uDiffusion.value = lens.diffusion
    this.gradePass.uniforms.uExposure.value = lens.exposure
    const { look } = print
    const grade = this.gradePass.uniforms
    grade.uGrain.value = 0.017 * Math.sqrt(lens.iso / 100) + print.grain * 0.13
    grade.uGrainSize.value = Math.max(1, Math.round(taking?.finer ?? 1))
    grade.uLight.value = print.light
    grade.uSaturation.value = look.saturation
    grade.uContrast.value = look.contrast
    grade.uWarmth.value = look.warmth
    grade.uFade.value = look.fade
    grade.uTone.value.fromArray(look.tone)
    grade.uShadows.value.fromArray(look.shadows)
    grade.uLights.value.fromArray(look.lights)
    grade.uVignette.value = print.vignette
    grade.uKept.value.copy(kept)
    this.dust.material.uniforms.uPixels.value =
      whole.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))

    // The backdrop is painted for a neutral print, so cancel out each lens's brightness.
    scene.backgroundIntensity = 1 / lens.exposure
    renderer.setRenderTarget(this.scene)
    renderer.clear()
    renderer.render(scene, camera)

    this.composePass.uniforms.uAir.value = 1 - plain
    this.gradePass.uniforms.uPlain.value = plain
    if (plain < 1) this.draw(this.hazePass, this.haze)
    this.draw(this.preparePass, this.prepared)
    this.draw(this.bokehPass, this.bokeh)
    this.draw(this.composePass, this.composed)

    const autoClear = renderer.autoClear
    renderer.autoClear = false
    if (plain < 1) {
      this.drift(time)
      // Rain washes it out of the air.
      this.dust.material.uniforms.uShown.value = (1 - plain) * (1 - clayUniforms.uRain.value)
      renderer.setRenderTarget(this.composed)
      renderer.render(this.dustScene, camera)
    }

    let source: THREE.WebGLRenderTarget = this.composed
    for (const target of this.glow) {
      this.downPass.uniforms.tInput.value = source.texture
      this.downPass.uniforms.uTexel.value.set(1 / source.width, 1 / source.height)
      this.draw(this.downPass, target)
      source = target
    }
    for (let i = GLOW_LEVELS - 1; i > 0; i--) {
      const from = this.glow[i]
      this.upPass.uniforms.tInput.value = from.texture
      this.upPass.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      this.upPass.uniforms.uGain.value = 1
      this.draw(this.upPass, this.glow[i - 1])
    }
    this.draw(this.gradePass, sheet)
    renderer.autoClear = autoClear

    this.prevViewProj.copy(this.viewProj)
    this.hasPrevious = true
  }

  /** The spot in the world that shows at a point of the frame drawn last, in shares of it from the bottom left. */
  worldAt(across: number, up: number): THREE.Vector3 {
    this.depthPass.uniforms.uAt.value.set(across, up)
    this.draw(this.depthPass, this.probe)
    const bytes = new Uint8Array(4)
    this.renderer.readRenderTargetPixels(this.probe, 0, 0, 1, 1, bytes)
    this.renderer.setRenderTarget(null)
    const depth = bytes[0] / 255 + bytes[1] / 255 ** 2 + bytes[2] / 255 ** 3
    return new THREE.Vector3(across * 2 - 1, up * 2 - 1, depth * 2 - 1).applyMatrix4(this.invViewProj)
  }

  /** Draws a part of the view again at a size of its own, off the screen. Null if it cannot be made. */
  take(scene: THREE.Scene, camera: THREE.PerspectiveCamera, settings: FrameSettings, { view, frame, longSide }: Exposure): HTMLCanvasElement | null {
    const scale = longSide / Math.max(frame.width, frame.height)
    const width = Math.max(2, Math.round(frame.width * scale))
    const height = Math.max(2, Math.round(frame.height * scale))
    const paper = document.createElement('canvas')
    paper.width = width
    paper.height = height
    // Kept out of the graphics card, which is busy with the map and slow to give a picture back.
    const pen = paper.getContext('2d', { willReadFrequently: true })
    if (!pen) return null
    const before = this.sized
    const sheet = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false })
    const pixels = new Uint8ClampedArray(width * height * 4)
    try {
      this.taking = { width: view.width * scale, height: view.height * scale, finer: scale / before[2] }
      this.setSize(width, height, 1)
      camera.setViewOffset(view.width, view.height, frame.x, frame.y, frame.width, frame.height)
      this.render(scene, camera, { ...settings, light: false, delta: 0, kept: ALL }, sheet)
      this.renderer.readRenderTargetPixels(sheet, 0, 0, width, height, pixels)
    } finally {
      this.taking = null
      camera.clearViewOffset()
      this.renderer.setRenderTarget(null)
      this.setSize(...before)
      sheet.dispose()
    }
    // The graphics card counts its rows from the bottom.
    const picture = pen.createImageData(width, height)
    const row = width * 4
    for (let y = 0; y < height; y++) picture.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row)
    pen.putImageData(picture, 0, 0)
    return paper
  }

  /** Moves the dust, and leaves out every speck outside the picture. */
  private drift(time: number) {
    const { geometry } = this.dust
    const { position, aSeed } = geometry.attributes
    const index = geometry.index as THREE.BufferAttribute
    const { speck, dustStart: start } = this
    this.frustum.setFromProjectionMatrix(this.viewProj)
    this.risen += (time - this.driftedAt) * (1 - 2.6 * clayUniforms.uCold.value)
    this.driftedAt = time
    let shown = 0
    for (let i = 0; i < DUST_COUNT; i++) {
      const a = aSeed.getX(i)
      const b = aSeed.getY(i)
      speck.set(
        start[i * 3] + Math.sin(time * 0.11 * (0.5 + a) + b * 6.28) * 6,
        2 + THREE.MathUtils.euclideanModulo(start[i * 3 + 1] + this.risen * (0.25 + a * 0.5), DUST_RISE),
        start[i * 3 + 2] + Math.cos(time * 0.09 * (0.5 + b) + aSeed.getZ(i) * 6.28) * 6,
      )
      if (this.frustum.planes.some((plane) => plane.distanceToPoint(speck) < -DUST_MARGIN)) continue
      position.setXYZ(i, speck.x, speck.y, speck.z)
      index.setX(shown, i)
      shown += 1
    }
    position.needsUpdate = true
    index.needsUpdate = true
    geometry.setDrawRange(0, shown)
    this.dust.visible = shown > 0
  }

  private draw(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material
    this.renderer.setRenderTarget(target)
    this.quad.render(this.renderer)
  }

  dispose() {
    this.scene.depthTexture?.dispose()
    for (const t of [this.scene, this.haze, this.prepared, this.bokeh, this.composed, this.probe, ...this.glow]) t.dispose()
    for (const m of [
      this.hazePass,
      this.preparePass,
      this.bokehPass,
      this.composePass,
      this.downPass,
      this.upPass,
      this.gradePass,
      this.depthPass,
      this.dust.material,
    ]) m.dispose()
    this.dust.geometry.dispose()
    this.quad.dispose()
  }
}
