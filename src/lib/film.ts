import { clayUniforms } from './clayMaterial'

/*
 * The film that the map is shown with, from the light in the picture to the colours on the screen: its curve, its
 * colours, and the look that each weather gives it. The other way around, it tells what light a colour takes, for what
 * should come through just as it was mixed.
 */

/** How much light the film takes in for the picture that is being drawn, or 0 where there is no film. */
export const filmExposure = { value: 0 }

/** What `FILM_GLSL` needs. */
export const filmUniforms = () => ({
  uNight: clayUniforms.uNight,
  uGloom: clayUniforms.uGloom,
  uCold: clayUniforms.uCold,
  uRain: clayUniforms.uRain,
  uMist: clayUniforms.uMist,
})

export const FILM_GLSL = /* glsl */ `
uniform float uNight;
uniform float uGloom;
uniform float uCold;
uniform float uRain;
uniform float uMist;
// One film look: how much colour is left, a tint for the shadows and one for the lights, how much the darks are lifted
// to a haze of their own colour, and how strong the contrast is. Lamps and red roofs keep more of their colour.
vec3 look(vec3 color, float colour, vec3 shadows, vec3 lights, vec3 lift, float contrast) {
  float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float warm = smoothstep(0.02, 0.25, color.r - color.b);
  color = max(mix(vec3(grey), color, mix(colour, max(colour, min(1.0, colour + 0.22)), warm)), 0.0);
  color *= mix(shadows, lights, smoothstep(0.02, 0.50, grey));
  // Around the middle grey, so the picture gets no brighter or darker by it.
  color = 0.18 * pow(max(color, 0.0) / 0.18, vec3(contrast));
  return color + lift * (1.0 - smoothstep(0.0, 0.6, grey));
}
// Each weather has a look of its own, and every one of them keeps its colours: the campus should be a pleasure to walk
// in whatever it does outside. A sunny day is left as it is.
vec3 weathered(vec3 color) {
  // Nights are blue already.
  float day = 1.0 - 0.6 * uNight;
  // Clouds: soft, even light, as bright as it gets without a sun.
  if (uGloom > 0.0) color = mix(color, look(color, 0.95, vec3(0.97, 1.01, 1.08), vec3(1.05, 1.05, 1.06), vec3(0.006, 0.009, 0.013), 0.95), uGloom * day);
  // Rain: everything washed and lush, with turquoise in the shade. In a storm that turns to violet.
  if (uRain > 0.0) {
    float storm = smoothstep(0.8, 1.0, uRain);
    vec3 shadows = mix(vec3(0.78, 0.99, 1.10), vec3(0.79, 0.87, 1.12), storm);
    vec3 lights = mix(vec3(0.95, 1.01, 1.04), vec3(0.89, 0.92, 1.02), storm);
    color = mix(color, look(color, mix(1.00, 0.92, storm), shadows, lights, vec3(0.002, 0.005, 0.009), mix(1.04, 1.08, storm)), min(1.0, uRain * 1.25) * day);
  }
  // Winter: crisp and clear, blue in the shade and cream in the sun.
  if (uCold > 0.0) color = mix(color, look(color, 0.86, vec3(0.88, 1.01, 1.24), vec3(1.05, 1.06, 1.09), vec3(0.003, 0.007, 0.015), 1.04), uCold * day);
  // Fog, without the rain or the cold that bring a little of it along: pearl with a little peach, as early in the morning.
  float fog = max(0.0, uMist - 0.4) / 0.6;
  if (fog > 0.0) color = mix(color, look(color, 0.96, vec3(1.05, 1.03, 1.09), vec3(1.13, 1.07, 1.03), vec3(0.008, 0.008, 0.010), 0.98), fog * day);
  return color;
}
vec3 filmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
// The middle tones are opened up, so what lies in the shade keeps its colour.
vec3 openedUp(vec3 color) { return pow(color, vec3(mix(0.82, 0.80, uNight))); }
// The colours of the print, from what the curve of the film makes of the light.
vec3 printed(vec3 film) {
  vec3 color = openedUp(film);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  // Muted colours gain the most, and strong ones, such as the roofs, are left as they are.
  float most = max(color.r, max(color.g, color.b));
  float strong = (most - min(color.r, min(color.g, color.b))) / max(most, 0.001);
  float gain = mix(mix(1.28, 1.18, uNight), 0.98, strong);
  // Pale walls in the shade would turn orange, so they are calmed instead.
  float dingy = smoothstep(0.0, 0.03, color.r - color.g) * (1.0 - smoothstep(0.12, 0.45, luma)) * (1.0 - smoothstep(0.55, 0.8, strong));
  color = max(mix(vec3(luma), color, mix(gain, 0.62, dingy)), 0.0);
  // Sunlit lawns and trees lose the yellow that turns them olive.
  float leafy = smoothstep(-0.03, 0.07, color.g - color.r) * smoothstep(0.0, 0.06, color.g - color.b) * (1.0 - uNight);
  color *= mix(vec3(1.0), vec3(0.88, 1.07, 0.96), leafy);
  color.b += 0.06 * leafy * color.g;
  // Blue in the shadows against gold in the light: the sun by day, lamps by night. White stays nearly white by day.
  vec3 cool = mix(vec3(0.92, 0.99, 1.09), vec3(0.84, 0.95, 1.17), uNight);
  vec3 warm = mix(vec3(1.03, 1.00, 0.97), vec3(1.12, 1.01, 0.86), uNight);
  color *= mix(cool, warm, smoothstep(0.03, 0.62, luma));
  color = mix(color, color * color * (3.0 - 2.0 * color), 0.46);
  return weathered(color);
}
`

/** The light that a colour takes to come out of the film as it is. Goes after `FILM_GLSL`. */
export const BEFORE_FILM_GLSL = /* glsl */ `
uniform float uFilm;
vec3 beforeFilm(vec3 wanted) {
  if (uFilm <= 0.0) return wanted;
  // The brightest white would take more light than there is, and glow. It gives way without a change of colour.
  wanted = max(wanted, 0.0);
  wanted *= min(1.0, 0.9 / max(max(wanted.r, wanted.g), max(wanted.b, 0.001)));
  // The colours have no way back that can be written down, so it is found in a few steps.
  vec3 film = wanted;
  for (int i = 0; i < 5; i++) film = clamp(film * (wanted + 0.002) / (printed(film) + 0.002), 0.0002, 0.96);
  // The curve has one.
  vec3 a = 2.51 - 2.43 * film;
  vec3 b = 0.03 - 0.59 * film;
  return (sqrt(b * b + 0.56 * a * film) - b) / (2.0 * a) / uFilm;
}
`
