/** Shared GLSL. Value noise with analytic derivatives (after Inigo Quilez). */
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
  float n = clayNoise(vec3(q.x * 0.052 + time * 0.006, q.y * 0.012, 3.7)).x * 0.68
          + clayNoise(vec3(q.x * 0.15, q.y * 0.008, 9.1 + time * 0.01)).x * 0.32;
  return smoothstep(0.40, 0.66, n);
}
`
