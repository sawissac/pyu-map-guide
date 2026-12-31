import * as THREE from 'three'
import type { ChibiModel } from './chibiModel'
import { PAINT_SLOTS } from './chibiModel'
import { CHIBI_TALL } from './chibiLooks'
import { BEFORE_FILM_GLSL, FILM_GLSL, filmExposure, filmUniforms } from './film'

/*
 * Draws boys and girls by the dozen: the graphics card bends each one by its own place in its own move, and colours it by
 * its own row of paints. What it needs to know of each comes in place of the colour of an instance:
 *   x, y: the columns of the two poses it is between
 *   z:    colours + 64 * face + 512 * extra, and behind the point how much of the second pose there is
 *
 * They are lit like in a studio and not by the sun of the map, and their colours come through the film of the map just as
 * they were mixed. So they look the same here as on the page they were tried out on, blender/prototype/index.html.
 */

/** Packs the last of the three numbers. */
export const packLook = (colors: number, face: number, extra: boolean, share: number) => colors + 64 * (face + 1) + (extra ? 512 : 0) + Math.min(share, 0.999)

/** The number that glasses and bows are marked with, after those of the four faces. */
const EXTRA = 5

const POSE = /* glsl */ `
uniform sampler2D uBones;
uniform float uUnit;
attribute vec4 aMark;
attribute vec4 aJoints;
attribute vec4 aWeights;
vec4 boneX;
vec4 boneY;
vec4 boneZ;
void chibiBones(float column, float share) {
  vec2 size = vec2(textureSize(uBones, 0));
  float x = (column + 0.5) / size.x;
  for (int i = 0; i < 4; i++) {
    float much = aWeights[i] * share;
    if (much == 0.0) continue;
    float row = aJoints[i] * 3.0;
    boneX += textureLod(uBones, vec2(x, (row + 0.5) / size.y), 0.0) * much;
    boneY += textureLod(uBones, vec2(x, (row + 1.5) / size.y), 0.0) * much;
    boneZ += textureLod(uBones, vec2(x, (row + 2.5) / size.y), 0.0) * much;
  }
}
// Where a point on one bone has gone.
vec3 chibiCarried(float bone, vec3 point) {
  vec2 size = vec2(textureSize(uBones, 0));
  vec4 at = vec4(point, 1.0);
  vec3 row = (bone * 3.0 + vec3(0.5, 1.5, 2.5)) / size.y;
  vec2 x = (instanceColor.xy + 0.5) / size.x;
  float share = fract(instanceColor.z);
  vec3 here = vec3(dot(textureLod(uBones, vec2(x.x, row.x), 0.0), at), dot(textureLod(uBones, vec2(x.x, row.y), 0.0), at), dot(textureLod(uBones, vec2(x.x, row.z), 0.0), at));
  if (share == 0.0) return here;
  return mix(here, vec3(dot(textureLod(uBones, vec2(x.y, row.x), 0.0), at), dot(textureLod(uBones, vec2(x.y, row.y), 0.0), at), dot(textureLod(uBones, vec2(x.y, row.z), 0.0), at)), share);
}
void chibiPose() {
  boneX = boneY = boneZ = vec4(0.0);
  float share = fract(instanceColor.z);
  chibiBones(instanceColor.x, 1.0 - share);
  if (share > 0.0) chibiBones(instanceColor.y, share);
}
vec3 chibiTurned(vec3 way) { return vec3(dot(boneX.xyz, way), dot(boneY.xyz, way), dot(boneZ.xyz, way)); }
// Faces, glasses and bows that this one does not wear shrink to a point.
vec3 chibiAt(vec3 beside) {
  vec4 at = vec4(position * uUnit + beside, 1.0);
  int look = int(instanceColor.z);
  int own = int(aMark.y);
  bool worn = own == 0 || (own == ${EXTRA} ? look >= 512 : own == (look % 512) / 64);
  return worn ? vec3(dot(boneX, at), dot(boneY, at), dot(boneZ, at)) : vec3(0.0);
}
`

const PAINTS = /* glsl */ `
uniform highp sampler2D uPaint;
vec4 chibiPaint(ivec2 place, int column) { return texelFetch(uPaint, ivec2(column * ${PAINT_SLOTS} + place.x, place.y), 0); }
`

/** What reaches one of all that is around it, and how that gets onto the screen. */
const AROUND = /* glsl */ `
${FILM_GLSL}
${BEFORE_FILM_GLSL}
uniform float uPlain;
// They are part of the evening and of the weather, but keep their colours.
vec3 chibiShown(vec3 color, float open) {
  vec3 light = mix(vec3(0.66, 0.70, 0.80), vec3(1.0), mix(open, 1.0, 0.7 * max(uGloom, uNight)));
  light *= mix(vec3(1.0), vec3(0.88, 0.91, 0.95), uGloom * (1.0 - uNight));
  light *= mix(vec3(1.0), vec3(0.52, 0.51, 0.59), uNight);
  // There is neither on the flat map, and its paper takes on colours as they are.
  return mix(beforeFilm(color * light), color, uPlain);
}
`

const SKIN_VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
// The middle of the head with the hair, in units of the model.
const vec3 HEAD_AT = vec3(0.0, 10.9, -0.2);
${POSE}
uniform vec4 uBlush;
uniform float uHead;
attribute vec4 aPaint;
attribute vec2 aArt;
varying vec4 vPaint;
varying vec2 vArt;
varying vec3 vNormal;
varying vec3 vToEye;
varying vec4 vToHead;
flat varying ivec2 vChibi;
flat varying float vBlush;
void main() {
  chibiPose();
  vec3 objectNormal = chibiTurned(normal);
  #include <defaultnormal_vertex>
  vNormal = transformedNormal;
  vec3 transformed = chibiAt(vec3(0.0));
  vPaint = aPaint;
  vArt = aArt * 4.0;
  int look = int(instanceColor.z);
  vChibi = ivec2(int(aMark.x), look % 64);
  vBlush = uBlush[clamp((look % 512) / 64 - 1, 0, 3)];
  #include <project_vertex>
  vToEye = -mvPosition.xyz;
  // The way to the middle of the head, in units of the model as the camera sees them, and how much this is on the head.
  vec3 toHead = chibiCarried(uHead, HEAD_AT) - transformed;
  vToHead.xyz = mat3(modelViewMatrix) * mat3(instanceMatrix) * toHead / length(instanceMatrix[1].xyz);
  vToHead.w = 0.0;
  for (int i = 0; i < 4; i++) if (abs(aJoints[i] - uHead) < 0.5) vToHead.w += aWeights[i];
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  // Only what stands well clear of them throws its shadow on them: their own light comes from elsewhere.
  float clear = 1.3 * ${CHIBI_TALL.toFixed(1)} * length(instanceMatrix[1].xyz);
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i++) {
    vDirectionalShadowCoord[i].z -= clear * length(vec3(directionalShadowMatrix[i][0].z, directionalShadowMatrix[i][1].z, directionalShadowMatrix[i][2].z));
  }
  #pragma unroll_loop_end
  #endif
}
`

/** The same strokes as on the model: shade, light, blush, shine and the dark where two things meet. Then the eyes. */
const SKIN_FRAGMENT = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${PAINTS}
${AROUND}
varying vec4 vPaint;
varying vec2 vArt;
varying vec3 vNormal;
varying vec3 vToEye;
varying vec4 vToHead;
flat varying ivec2 vChibi;
flat varying float vBlush;

// The lamps of the studio go around with the camera, so that everybody is lit from the front from wherever they are seen.
const vec3 SUN = vec3(1.750, 1.613, 1.468);
const vec3 SUN_AT = vec3(-0.292, 0.729, 0.620);
const vec3 FILL = vec3(0.550, 0.479, 0.470);
const vec3 FILL_AT = vec3(0.683, 0.342, 0.645);
const vec3 SKY = vec3(1.250, 1.173, 1.152);
const vec3 FLOOR = vec3(0.730, 0.563, 0.599);

// How much of a lamp a surface throws back as a shine.
float shine(vec3 lamp, vec3 toEye, vec3 normal, float rough) {
  float a = pow2(max(rough, 0.0525));
  vec3 middle = normalize(lamp + toEye);
  float nl = saturate(dot(normal, lamp));
  float nv = saturate(dot(normal, toEye));
  float nh = saturate(dot(normal, middle));
  float a2 = a * a;
  float spread = a2 / (PI * pow2(nh * nh * (a2 - 1.0) + 1.0));
  float seen = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 0.0001);
  float much = 0.04 + 0.96 * pow(1.0 - saturate(dot(toEye, middle)), 5.0);
  return nl * spread * seen * much;
}

// The large head shades the neck and the shoulders. It is taken for a ball. On the head itself the shade is painted.
float pastHead(vec3 lamp) {
  float along = dot(vToHead.xyz, lamp);
  float past = smoothstep(3.3, 4.2, length(vToHead.xyz - lamp * along));
  return max(past, max(1.0 - smoothstep(-0.5, 0.5, along), smoothstep(0.2, 0.6, vToHead.w)));
}

// How much of the map's sun and sky gets past the houses and trees.
float inTheOpen() {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  float open = 0.0;
  DirectionalLightShadow lamp;
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i++) {
    lamp = directionalLightShadows[i];
    open += getShadow(directionalShadowMap[i], lamp.shadowMapSize, lamp.shadowIntensity, lamp.shadowBias, lamp.shadowRadius, vDirectionalShadowCoord[i]);
  }
  #pragma unroll_loop_end
  return open / float(NUM_DIR_LIGHT_SHADOWS);
  #else
  return 1.0;
  #endif
}

void main() {
  vec4 base = chibiPaint(vChibi, 0);
  vec4 light = chibiPaint(vChibi, 1);
  vec4 gleam = chibiPaint(vChibi, 2);
  vec4 shade = chibiPaint(vChibi, 3);
  vec4 blush = chibiPaint(vChibi, 4);
  vec3 c = mix(base.rgb, base.rgb * shade.rgb, clamp(-vPaint.x, 0.0, 1.0));
  c = mix(c, light.rgb, clamp(vPaint.x, 0.0, 1.0));
  c = mix(c, blush.rgb, clamp(vPaint.z * shade.a * vBlush, 0.0, 1.0));
  c = mix(c, gleam.rgb, 0.92 * smoothstep(0.0, 0.45, vPaint.y));
  c = mix(c, c * shade.rgb * 0.45, clamp(vPaint.w, 0.0, 1.0) * gleam.a);

  int drawn = int(blush.a + 0.5);
  if (drawn == 0) {
    vec3 normal = normalize(vNormal);
    vec3 toEye = normalize(vToEye);
    // On the flat map they lie on their backs, and up is where their heads are.
    vec3 up = normalize(mix((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, vec3(0.0, 1.0, 0.0), uPlain));
    vec3 ahead = normalize(cross(vec3(1.0, 0.0, 0.0), up));
    mat3 studio = mat3(cross(up, ahead), up, ahead);
    vec3 sun = studio * SUN_AT;
    vec3 fill = studio * FILL_AT;
    vec3 direct = SUN * pastHead(sun);
    vec3 lit = mix(FLOOR, SKY, 0.5 + 0.5 * dot(normal, up)) + direct * saturate(dot(normal, sun)) + FILL * saturate(dot(normal, fill));
    // Skin and cloth let some light through.
    c = c * (lit * RECIPROCAL_PI + light.a) + direct * shine(sun, toEye, normal, base.a) + FILL * shine(fill, toEye, normal, base.a);
  }
  if (drawn == 1) c = mix(vec3(1.0), vec3(0.624, 0.552, 0.672), smoothstep(0.02, 0.42, vArt.y));
  if (drawn == 2) {
    vec3 dark = light.rgb * light.rgb * 0.03 + 0.006;
    c = mix(light.rgb, light.rgb * light.rgb * 0.4, smoothstep(-0.9, -0.3, vArt.y));
    c = mix(c, dark, smoothstep(-0.22, 0.3, vArt.y));
    c = mix(c, dark * 0.6, smoothstep(0.86, 0.97, length(vArt)));
  }
  if (drawn == 3) c = mix(c, vec3(0.156, 0.034, 0.023), smoothstep(0.62, 0.98, vArt.x));

  gl_FragColor = vec4(chibiShown(min(c, 1.0), inTheOpen()), 1.0);
  #include <colorspace_fragment>
}
`

/** The ink line: they are drawn once more a little larger, from the inside. */
const INK_VERTEX = /* glsl */ `
#include <common>
${POSE}
${PAINTS}
attribute vec4 aHull;
flat varying vec3 vInk;
void main() {
  vec4 ink = chibiPaint(ivec2(int(aMark.x), int(instanceColor.z) % 64), 5);
  vInk = ink.rgb;
  chibiPose();
  vec3 transformed = chibiAt(aHull.xyz * ink.a);
  #include <project_vertex>
  if (ink.a == 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`

const INK_FRAGMENT = /* glsl */ `
#include <common>
${AROUND}
flat varying vec3 vInk;
void main() {
  gl_FragColor = vec4(chibiShown(vInk, 1.0), 1.0);
  #include <colorspace_fragment>
}
`

/** How flat the map is, from 0 to 1. Written by whoever draws them on the flat map. */
export const chibiPlain = { value: 0 }

export type ChibiMaterials = { skin: THREE.Material; ink: THREE.Material; shadow: THREE.Material }

/** What one of the two is drawn with, the ink line around it, and its shadow. */
export function createChibiMaterials({ bones, head, paint, unit, blush }: ChibiModel): ChibiMaterials {
  const pose = { uBones: { value: bones }, uUnit: { value: unit } }
  const colours = { ...pose, ...filmUniforms(), uPaint: { value: paint }, uPlain: chibiPlain, uFilm: filmExposure }
  const skin = new THREE.ShaderMaterial({
    vertexShader: SKIN_VERTEX,
    fragmentShader: SKIN_FRAGMENT,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...colours, uBlush: { value: blush }, uHead: { value: head } },
    lights: true,
  })
  const ink = new THREE.ShaderMaterial({ vertexShader: INK_VERTEX, fragmentShader: INK_FRAGMENT, uniforms: colours, side: THREE.BackSide })

  const shadow = new THREE.MeshDepthMaterial()
  shadow.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pose)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${POSE}`)
      .replace('#include <begin_vertex>', 'chibiPose();\nvec3 transformed = chibiAt(vec3(0.0));')
  }
  shadow.customProgramCacheKey = () => 'clay-chibi-shadow'
  return { skin, ink, shadow }
}
