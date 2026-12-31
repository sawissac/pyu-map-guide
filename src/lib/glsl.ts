/**
 * Shared GLSL. Value noise with analytic derivatives (after Inigo Quilez). A shader that needs only its value or only
 * its slope asks for that, which with CLAY_BAKED is one look into a texture. See bakedNoise.ts.
 */
export const NOISE_GLSL = /* glsl */ `
float clayHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
// x: value, yzw: gradient
vec4 clayNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * w * w * (w * (w - 2.0) + 1.0);
  float a = clayHash(i);
  float b = clayHash(i + vec3(1.0, 0.0, 0.0));
  float c = clayHash(i + vec3(0.0, 1.0, 0.0));
  float d = clayHash(i + vec3(1.0, 1.0, 0.0));
  float e = clayHash(i + vec3(0.0, 0.0, 1.0));
  float f = clayHash(i + vec3(1.0, 0.0, 1.0));
  float g = clayHash(i + vec3(0.0, 1.0, 1.0));
  float h = clayHash(i + vec3(1.0, 1.0, 1.0));
  float k1 = b - a;
  float k2 = c - a;
  float k3 = e - a;
  float k4 = a - b - c + d;
  float k5 = a - c - e + g;
  float k6 = a - b - e + f;
  float k7 = -a + b + c - d + e - f - g + h;
  return vec4(
    a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(
      k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z,
      k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x,
      k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y
    )
  );
}
#ifdef CLAY_BAKED
uniform sampler3D uNoiseValues;
uniform sampler3D uNoiseSlopes;
float clayValue(vec3 x) {
  vec3 i = floor(x);
  vec3 w = x - i;
  return texture(uNoiseValues, (i + 0.5 + w * w * w * (w * (w * 6.0 - 15.0) + 10.0)) / 64.0).x;
}
vec3 claySlope(vec3 x) { return texture(uNoiseSlopes, x / 16.0 + 0.5 / 64.0).xyz * 4.0 - 2.0; }
#else
float clayValue(vec3 x) { return clayNoise(x).x; }
vec3 claySlope(vec3 x) { return clayNoise(x).yzw; }
#endif
// How evenly the paint of a surface took, as patches of a hand and of a thumb.
float clayGrainy(vec3 p) { return clayValue(p * 0.55 + 11.0) * 0.6 + clayValue(p * 2.3) * 0.4; }
`

/**
 * Cloud-break mask for the low sun behind the set. The same pattern shapes the
 * light on the clay, the shafts in the haze and the glow on the dust, so all
 * three line up.
 */
export const SHAFT_GLSL = /* glsl */ `
uniform vec3 uShaftDir;
float shaftMask(vec3 p, float time) {
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uShaftDir));
  vec3 up = cross(uShaftDir, side);
  vec2 q = vec2(dot(p, side), dot(p, up));
  // Hardly any change with height, so each ray stays whole when looked at through the air.
  float n = clayValue(vec3(q.x * 0.052 + time * 0.006, q.y * 0.012, 3.7)) * 0.68
          + clayValue(vec3(q.x * 0.15, q.y * 0.008, 9.1 + time * 0.01)) * 0.32;
  return smoothstep(0.40, 0.66, n);
}
`

/**
 * The lawn as painted in broad strokes: a few flat greens in wide patches, each a little darker towards the next one.
 * They lie close together, or the lawn looks spotted from high up. The ground and the grass on it both use this, so a
 * tuft only stands out where it overlaps another green. Needs NOISE_GLSL.
 */
export const LAWN_GLSL = /* glsl */ `
const float LAWN_GREENS = 5.0;
vec3 lawnPaint(vec2 p) {
  float broad = clayValue(vec3(p * 0.04, 2.0));
  float small = clayValue(vec3(p * 0.27, 7.0));
  float level = smoothstep(0.18, 0.82, broad * 0.75 + small * 0.25) * LAWN_GREENS;
  float tone = (floor(level) + fract(level) * 0.3) / LAWN_GREENS;
  vec3 deep = vec3(0.092, 0.244, 0.045);
  vec3 leaf = vec3(0.112, 0.275, 0.048);
  vec3 sunny = vec3(0.140, 0.312, 0.053);
  return tone < 0.5 ? mix(deep, leaf, tone * 2.0) : mix(leaf, sunny, tone * 2.0 - 1.0);
}
`
