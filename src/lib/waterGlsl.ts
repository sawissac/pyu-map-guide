/** How far the water lies below the lawn, in world units. */
export const WATER_DROP = 0.5

/**
 * Painted water, sunk into the ground: teal, paler near the bank, with a net of light drifting over it and the odd
 * fish deep down. The ground is flat, so banks and depth are worked out along the line of sight instead of
 * modelled. Needs NOISE_GLSL and readField.
 */
export const WATER_GLSL = /* glsl */ `
// How fast the light, the ripples and the water's edge move. 1 is lively, 0 stands still.
const float WATER_PACE = 0.3;
const float WATER_DROP = ${WATER_DROP.toFixed(3)};
// Distance to the water's edge, negative inside. It runs on below roads, as those have bridges and a surface of their own.
float waterEdge(vec4 f) { return f.z; }
// Tufts of grass over the edge.
float bankTufts(vec2 p) {
  return (clayNoise(vec3(p * 2.4, 4.0)).x - 0.5) * 0.20 + (clayNoise(vec3(p * 6.5, 9.0)).x - 0.5) * 0.13;
}
// A net of light: the borders between cells that never hold still. It is thin in places, and gone in others.
float lightNet(vec2 p, float time, float soft) {
  vec4 sway = clayNoise(vec3(p * 1.15, time * 0.16));
  p += sway.yz * 0.20;
  vec2 cell = floor(p);
  vec2 q = p - cell;
  float first = 8.0;
  float second = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      float h = clayHash(vec3(cell + o, 17.0));
      vec2 at = o + 0.5 + 0.36 * sin(time * (0.35 + 0.3 * h) + vec2(h, fract(h * 57.3)) * 6.2832);
      float d = distance(at, q);
      if (d < first) { second = first; first = d; }
      else if (d < second) second = d;
    }
  }
  // A thin bright line with a faint glow along it.
  float border = second - first;
  float strong = smoothstep(0.28, 0.72, sway.x);
  float line = 1.0 - smoothstep(0.008, 0.03 + 0.055 * strong + soft, border);
  float glow = 1.0 - smoothstep(0.0, 0.30, border);
  return line * mix(0.22, 1.0, strong) + glow * glow * 0.20;
}
// The dark shape of a fish that goes round in the open water, away from the banks. Few squares have one.
float fishShade(vec2 p, float time) {
  const float SQUARE = 9.0;
  vec2 square = floor(p / SQUARE);
  float seed = clayHash(vec3(square, 21.0));
  vec2 middle = (square + 0.5) * SQUARE;
  if (seed < 0.82 || waterEdge(readField(middle)) > -2.3) return 0.0;
  float own = fract(seed * 91.7);
  float way = own > 0.5 ? 1.0 : -1.0;
  float turn = way * time * 0.16 + seed * 40.0;
  vec2 outward = vec2(cos(turn), sin(turn));
  vec2 off = p - middle - outward * (1.2 + 0.2 * sin(time * 0.4 + own * 6.0));
  // Along the fish, nose first, and across it. The tail end swings.
  vec2 ahead = vec2(-outward.y, outward.x) * way;
  vec2 q = vec2(dot(off, ahead), dot(off, vec2(-ahead.y, ahead.x))) / (0.65 + 0.4 * own);
  q.y += sin(q.x * 7.0 + time * 5.0 + own * 9.0) * 0.045 * (1.0 - smoothstep(-0.35, 0.15, q.x));
  float body = 1.0 - smoothstep(0.75, 1.1, length(vec2((q.x - 0.03) / 0.27, q.y / 0.095)));
  float fan = (-0.22 - q.x) * 0.75;
  float tail = smoothstep(0.0, 0.03, fan - abs(q.y) + 0.02) * smoothstep(-0.40, -0.36, q.x);
  return max(body, tail);
}
`

/**
 * Lays the water into the ground shader. Expects the ground's colour in `base`, `fd` and `gp` for the spot on the
 * lawn, and `foot`, the size of a pixel there. Leaves how much of the pixel is below the lawn in `wet`.
 */
export const WATER_PAINT_GLSL = /* glsl */ `
float shore = waterEdge(fd);
if (abs(shore) < 0.4) shore += bankTufts(gp) * (1.0 - smoothstep(0.12, 0.5, foot));
float wet = 1.0 - smoothstep(-aa, aa, shore);
vec2 wp = gp;
if (wet > 0.0) {
  // On from the lawn along the line of sight, down to the water. Not too far, or a low camera would see across the land.
  vec3 sight = normalize(vClayPos - cameraPosition);
  vec2 run = sight.xz / max(-sight.y, 0.16);
  wp = gp + run * WATER_DROP;
  vec4 below = readField(wp);
  float inside = -waterEdge(below);

  // The bank, wherever the line of sight meets land first.
  float wall = 1.0 - smoothstep(-aa, aa, inside);
  float open = 1.0 - wall;
  vec3 paint = vec3(0.0);
  if (open > 0.0) {
    float deep = smoothstep(0.0, 3.6, inside);
    paint = mix(vec3(0.040, 0.340, 0.250), vec3(0.000, 0.190, 0.165), deep);
    // Only from nearby, and a little deeper than the surface.
    float close = 1.0 - smoothstep(0.02, 0.045, foot);
    if (close > 0.0) paint *= 1.0 - 0.5 * close * fishShade(wp + run * 0.35, uStepTime);

    // Small next to a car, or the pond would look like a puddle. From high up a net a little wider takes over, since
    // this one would only flicker there, and it fades with the distance.
    float far = smoothstep(0.055, 0.10, foot);
    float net = 0.0;
    if (far < 1.0) net += (1.0 - far) * lightNet(wp * 1.7, uStepTime * WATER_PACE, foot * 2.2);
    if (far > 0.0) net += far * lightNet(wp * 0.95 + 5.0, uStepTime * WATER_PACE, foot * 1.0) * mix(0.75, 0.12, smoothstep(0.08, 0.45, foot));
    // Faint, and fainter from further off, and never quite even, or it looks like a grid.
    net *= mix(0.56, 0.27, smoothstep(0.006, 0.030, foot));
    net *= mix(0.65, 1.0, smoothstep(0.20, 0.80, clayNoise(vec3(wp * 0.21, uStepTime * 0.05 * WATER_PACE + 50.0)).x));
    paint += vec3(0.080, 0.420, 0.400) * net * mix(1.0, 0.8, deep);
    // The light that the faint net does not add.
    paint += vec3(0.008, 0.050, 0.050) * smoothstep(0.004, 0.10, foot);
    // It gives off a little light of its own at night.
    clayGlow += vec3(0.004, 0.040, 0.046) * net * uNight * open * wet;

    // The bank shades the water at its foot, and a pale line runs where the two meet.
    paint *= mix(0.62, 1.0, smoothstep(0.0, 0.75, inside)) * mix(0.5, 1.0, smoothstep(-0.35, 0.1, below.x));
    float lap = 0.075 + 0.035 * sin(uStepTime * 0.9 * WATER_PACE + clayNoise(vec3(wp * 0.7, 3.0)).x * 14.0);
    float line = (1.0 - smoothstep(lap * 0.5, lap + aa, inside)) * (1.0 - smoothstep(0.2, 0.6, foot));
    paint = mix(paint, vec3(0.300, 0.560, 0.530), line * 0.6);
  }
  if (wall > 0.0) {
    // How far down the bank, from 0 at the lawn to 1 at the water: a guess from both ends, and a better one from there.
    float above = max(-shore, 0.0);
    float down = above / max(above - inside, 0.001);
    vec4 there = readField(gp + run * WATER_DROP * down);
    down = clamp(down * above / max(above + waterEdge(there), 0.001), 0.0, 1.0);
    vec2 hit = gp + run * WATER_DROP * down;
    float e = 0.2;
    vec2 back = vec2(
      waterEdge(readField(hit + vec2(e, 0.0))) - waterEdge(readField(hit - vec2(e, 0.0))),
      waterEdge(readField(hit + vec2(0.0, e))) - waterEdge(readField(hit - vec2(0.0, e)))
    );
    back /= max(length(back), 0.001);
    // Warm earth in rough layers, or stone below a bridge.
    float grit = clayNoise(vec3(hit * 2.2, down * 2.6)).x;
    vec3 earth = mix(vec3(0.430, 0.200, 0.085), vec3(0.225, 0.100, 0.060), smoothstep(0.25, 0.95, down + (grit - 0.5) * 0.35));
    earth *= 0.86 + 0.28 * grit;
    earth = mix(earth, vec3(0.330, 0.300, 0.260) * (0.85 + 0.3 * grit), 1.0 - step(0.12, there.x));
    // Grass hangs down over it.
    float fringe = 0.16 + 0.34 * clayNoise(vec3(hit * 5.5, 12.0)).x;
    earth = mix(earth, base * mix(0.95, 0.60, down / fringe), 1.0 - smoothstep(fringe - 0.05, fringe + 0.05 + aa, down));
    paint = mix(paint, earth, wall);
    // It faces the water, not the sky.
    clayRelief += vec3(back.x, 0.0, back.y) * 0.9 * wall * wet;
  }
  base = mix(base, paint, wet);
  wet *= open;
}
`
