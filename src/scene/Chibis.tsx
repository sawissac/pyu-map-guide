import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { bridgeHeight } from '../lib/bridges'
import { MOVES, randomVariant } from '../lib/chibiLooks'
import { addChibi, addChibis, artOf, changeChibi, CHIBI_HEIGHT, chibiStage, chooseChibi, closeUpOn, FIRST_SOLID, getCast, isSolid, pickChibi, POSES, useCast, WHO, withMove, type Chibi, type ChibiLike } from '../lib/chibis'
import { clayUniforms } from '../lib/clayMaterial'
import { GRASS_HIGH, inGrass } from '../lib/grass'
import { sampleGround } from '../lib/groundField'
import { POOL, POOL_LEVEL, POOL_LIGHT, POOL_SHARP } from '../lib/lampPool'
import { campusPlanting } from '../lib/planting'
import { RIG_AZIMUTH } from '../lib/shots'
import { createSoftShade, PATCH } from '../lib/softShade'
import { toMap } from '../lib/space'
import { ChibiSolids, type Room, type Stance } from './ChibiSolids'
import type { View } from './view'

/** Shares of the frame's height a new one may fill. The camera goes up to a smaller one, and steps back from a larger one. */
const FILLS = { least: 0.2, most: 0.8 }
/** On the flat map nothing has a size to go by, so there a new one fills this share of the frame, if that takes no more than so many times its size. */
const ON_SHEET = { share: 0.3, most: 16 }
/** What those of a group do. The others would take more room than there is. */
const IN_GROUP = MOVES.filter(({ id }) => id === 'Idle' || id === 'Dance' || id === 'Cheer' || id === 'Sit')
/** Those of a group look about this far to either side of the camera, in degrees. */
const GLANCE = 28
/** Room round one in which a press still counts as on it, in CSS pixels. From afar they are tiny. */
const REACH = 12
/** How far apart those of a group stand, and how far off a tree's trunk, in world units for a chibi of size 1. */
const APART_IN_GROUP = { across: 0.62, deep: 0.55, tree: 0.7 }
/** Up to this high, a spot counts as open ground. */
const GROUND = 0.6
/** How far grass hangs over what it grows beside, in world units. */
const OVERHANG = -0.2
/** How far off a road, a pond or a wall those of a group are put, in world units. */
const CLEAR = 0.4
/** Light it always gets, by day and at night, or its face could not be made out in the shade. */
const LEAST = { day: 0.06, night: 0.2 }
/** Pixels between the two looks that tell a wall from ground. */
const APART = 5
/** How steeply a cutout is looked down on before it starts to lean back, in radians. */
const STEEPEST = 0.95
/** How far it leans back when seen from straight above, where it all but lies on the map. */
const LYING = 1.52
/** Drawn after the flat map, which is painted over all there is. */
const OVER_SHEET = 2

const { clamp } = THREE.MathUtils

const foot = new THREE.Vector3()
const top = new THREE.Vector3()
const spot = new THREE.Vector3()

/** A cutout, a unit high, with its feet at the origin. */
const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)

/** The light of a street lamp on what stands right by it. */
const LAMP_LIGHT = new THREE.Vector3(2.4, 1.4, 0.6)

/** Lit as one: a drawing has its own light and shade, and only takes the colour and the strength of the light it is in. */
const LIT_VERTEX = /* glsl */ `
#include <worldpos_vertex>
vStands = (modelMatrix * vec4(transformed, 1.0)).xyz;
#ifdef USE_SHADOWMAP
// Just over its head, clear of its own shadow, so that a tree or a house puts all of it in the shade.
worldPosition = vec4(uOver, 1.0);
#endif`
const LIT_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
normal = normalize((viewMatrix * vec4(uFacing, 0.0)).xyz);`
/** What the film does to colours, undone beforehand, so that a drawing keeps its own. */
const LIT_COLOR = /* glsl */ `
#include <map_fragment>
vec3 drawn = diffuseColor.rgb;
{
  vec3 y = drawn * 0.86;
  vec3 a = 2.51 - 2.43 * y;
  vec3 b = 0.03 - 0.59 * y;
  diffuseColor.rgb = (sqrt(b * b + 0.56 * a * y) - b) / (2.0 * a) * 1.3;
  // Less light gets down to the feet, and what does comes off the grass.
  diffuseColor.rgb *= mix(vec3(0.62, 0.70, 0.56), vec3(1.0), smoothstep(0.0, 0.34, vMapUv.y));
}`
const LIT_OUTPUT = /* glsl */ `
outgoingLight += diffuseColor.rgb * (uLamp * mix(1.15, 0.8, vMapUv.y) + mix(${LEAST.day.toFixed(2)}, ${LEAST.night.toFixed(2)}, uNight));
// The lamp's pool of light is a sheet that hangs before the legs, and is drawn over them. It is taken off here, or its edge
// would show as a line across them.
float sheet = ${POOL_LEVEL};
if (vStands.y < sheet && cameraPosition.y > sheet) {
  vec2 through = mix(vStands, cameraPosition, (sheet - vStands.y) / (cameraPosition.y - vStands.y)).xz;
  float away = distance(through, uLampAt) / ${(POOL / 2).toFixed(2)};
  outgoingLight /= 1.0 + uPool * uNight * pow(max(1.0 - away, 0.0), ${POOL_SHARP.toFixed(2)});
}
outgoingLight = mix(outgoingLight, drawn, uPlain);
#include <opaque_fragment>`

function createCutout(map: THREE.Texture) {
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const uniforms = {
    uPlain: { value: 0 },
    /** Which way it counts as facing, the spot over its head, and the light of the lamps around it. */
    uFacing: { value: new THREE.Vector3(0, 1, 0) },
    uOver: { value: new THREE.Vector3() },
    uLamp: { value: new THREE.Vector3() },
    /** The nearest lamp, as world x and z. */
    uLampAt: { value: new THREE.Vector2() },
    uPool: { value: new THREE.Vector3(...POOL_LIGHT) },
    uNight: clayUniforms.uNight,
    uGrass: clayUniforms.uGrass,
  }
  // Cut out rather than see-through, so that it has a depth for the lens to focus on.
  const material = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, blending: THREE.NoBlending })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = `uniform vec3 uOver;\nvarying vec3 vStands;\n${shader.vertexShader.replace('#include <worldpos_vertex>', LIT_VERTEX)}`
    shader.fragmentShader = `uniform float uPlain;\nuniform vec3 uFacing;\nuniform vec3 uLamp;\nuniform vec2 uLampAt;\nuniform vec3 uPool;\nuniform float uNight;\nuniform float uGrass;\nvarying vec3 vStands;\n${shader.fragmentShader
      .replace('#include <normal_fragment_begin>', LIT_NORMAL)
      .replace('#include <map_fragment>', LIT_COLOR)
      .replace('#include <opaque_fragment>', LIT_OUTPUT)}`
  }
  material.customProgramCacheKey = () => 'chibi'
  // Never seen itself. It stands square to the lights, so that the shadow has its shape from wherever it is looked at.
  const caster = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false })
  return { material, caster, uniforms }
}

/** The street lamp nearest to a spot, and how much of its light gets there, from 0 to 1. */
function lampBy(x: number, z: number) {
  const nearest = { x: 0, z: 0, away: Infinity }
  for (const prop of campusPlanting().props) {
    const away = Math.hypot(prop.x - x, prop.z - z)
    if (prop.kind === 'lamp' && away < nearest.away) Object.assign(nearest, { x: prop.x, z: prop.z, away })
  }
  return { ...nearest, light: Math.max(0, 1 - nearest.away / (POOL / 2)) ** 1.4 }
}

/** One on the screen, in CSS pixels: its feet, its middle, the way up, and its size. */
type Outline = { x: number; y: number; midX: number; midY: number; upX: number; upY: number; high: number; wide: number; near: number }

type FigureProps = {
  chibi: Chibi
  shade: THREE.Material
  view: View
  stance: RefObject<Stance>
  cards: Map<number, THREE.Mesh>
}

function Figure({ chibi, shade, view, stance, cards }: FigureProps) {
  const { id, at, flipped } = chibi
  const [x, y, z] = at
  const map = useLoader(THREE.TextureLoader, artOf(chibi.who, chibi.pose))
  const mesh = useRef<THREE.Mesh>(null)
  const cutout = useMemo(() => createCutout(map), [map])
  const camera = useThree((state) => state.camera)
  const aspect = useThree((state) => state.size.width / state.size.height)
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const shadow = useRef<THREE.Mesh>(null)
  const lamp = useMemo(() => lampBy(x, z), [x, z])
  const { width, height } = map.image as HTMLImageElement
  const high = CHIBI_HEIGHT * chibi.size
  const wide = (high * width) / height

  useEffect(() => {
    invalidate()
    return () => {
      cutout.material.dispose()
      cutout.caster.dispose()
    }
  }, [cutout, invalidate])

  // Its shadow goes along with it at once, and leaves with it.
  useEffect(() => {
    gl.shadowMap.needsUpdate = true
    return () => {
      gl.shadowMap.needsUpdate = true
    }
  }, [cutout, flipped, gl, wide, x, y, z])

  useEffect(() => {
    const own = mesh.current
    if (own) cards.set(id, own)
    invalidate()
    return () => {
      cards.delete(id)
    }
  }, [cards, id, invalidate])

  // After what it stands by is known, and before the frame is drawn.
  useFrame(() => {
    const { turn, lean, stretch } = stance.current
    // Near the edge of a wide view, what is upright leans outwards. Turned back by as much, it looks straight.
    foot.set(...at).project(camera)
    top.set(-Math.sin(lean) * Math.sin(turn), Math.cos(lean), -Math.sin(lean) * Math.cos(turn))
    top.multiplyScalar(high * stretch).add(spot.set(...at)).project(camera)
    const slant = foot.z < 1 && top.z < 1 && top.y > foot.y ? Math.atan(((top.x - foot.x) * aspect) / (top.y - foot.y) / stretch) : 0
    mesh.current?.rotation.set(-lean, turn, slant, 'YXZ')
    mesh.current?.scale.set(flipped ? -wide : wide, high * stretch, 1)
    const { uFacing, uLamp, uLampAt, uOver, uPlain } = cutout.uniforms
    uPlain.value = view.flatness
    uFacing.value.set(Math.sin(turn), 0.8, Math.cos(turn))
    uOver.value.set(x, y + high * 1.25, z)
    uLamp.value.copy(LAMP_LIGHT).multiplyScalar(lamp.light * clayUniforms.uNight.value)
    uLampAt.value.set(lamp.x, lamp.z)
    // Between the side of the sun and that of the key light, which stand nearly opposite each other.
    const sun = clayUniforms.uSunDir.value
    const key = THREE.MathUtils.degToRad(RIG_AZIMUTH - 45)
    shadow.current?.rotation.set(0, Math.atan2(Math.sin(key) - sun.x, Math.cos(key) - sun.z), 0)
    // What is see-through is drawn last. In the model that would put it over the clouds and the rain before it.
    cutout.material.transparent = view.flatness > 0
  }, 0.35)

  return (
    <group position={[at[0], at[1], at[2]]}>
      <mesh ref={mesh} geometry={card} material={cutout.material} renderOrder={OVER_SHEET + 1} receiveShadow />
      <mesh ref={shadow} geometry={card} material={cutout.caster} scale={[flipped ? -wide : wide, high, 1]} castShadow />
      <mesh geometry={PATCH} material={shade} position-y={0.012 + high * 0.008} scale={[wide * 1.05, 1, wide * 0.6]} renderOrder={OVER_SHEET} />
    </group>
  )
}

/** Chibi characters on the map in photo mode. The drawings stand upright and always face the camera, the others are in 3D. */
export function Chibis({ view, still }: { view: View; still: boolean }) {
  const { chibis } = useCast()
  const solids = useMemo(() => chibis.filter(isSolid), [chibis])
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const canvas = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
  const shade = useMemo(() => createSoftShade(), [])
  const stance = useRef<Stance>({ turn: 0, lean: 0, stretch: 1 })
  /** Their cutouts, once their pictures are there. */
  const cards = useMemo(() => new Map<number, THREE.Mesh>(), [])
  /** The room that the ones in 3D take, once their models are there. */
  const rooms = useMemo(() => new Map<number, Room>(), [])
  const outlines = useMemo(() => new Map<number, Outline>(), [])
  /** The camera of the last frame, with its tilt, from the screen to the world. */
  const unproject = useMemo(() => new THREE.Matrix4(), [])

  useEffect(
    () => () => {
      shade.map?.dispose()
      shade.dispose()
    },
    [shade],
  )

  useEffect(invalidate, [chibis, invalidate])

  useEffect(() => {
    /** What stands at a spot on the canvas. The nearest, if there are several. */
    const chibiAt = (x: number, y: number) => {
      let found: number | null = null
      let nearest = Infinity
      for (const [id, { midX, midY, upX, upY, high, wide, near }] of outlines) {
        const up = Math.abs((x - midX) * upX + (y - midY) * upY)
        const across = Math.abs((x - midX) * upY - (y - midY) * upX)
        // The corners of a picture are mostly empty.
        if (up > high / 2 + REACH || across > Math.max(REACH, wide * 0.42) || near >= nearest) continue
        nearest = near
        found = id
      }
      return found
    }

    /** Keeps the lens on it, about where its face is. */
    const focusOn = (at: Chibi['at'], tall: number) => view.photo?.focusOn(new THREE.Vector3(at[0], at[1] + tall * 0.6, at[2]))

    const look = (x: number, y: number, found: (spot: THREE.Vector3) => void) => {
      if (!view.photo) return
      view.photo.aim = { at: new THREE.Vector2(x, y), found }
      invalidate()
    }

    /** How high feet are at a spot of the world. In the grass they are down on the soil, and not on the tips of its blades. */
    const levelAt = (x: number, y: number, z: number) => {
      const soil = bridgeHeight(x, z)
      return view.flatness < 0.5 && y - soil < GRASS_HIGH && inGrass(x, z, OVERHANG) ? soil : y
    }

    /** Finds where feet can stand at a spot on the canvas. On a wall, that is the ground before it. */
    const footing = (x: number, y: number, found: (spot: THREE.Vector3) => void) =>
      look(x, y, (spot) =>
        look(x, y + APART, (below) => {
          const rise = spot.y - below.y
          const wall = spot.y > GROUND && rise > Math.hypot(spot.x - below.x, spot.z - below.z)
          if (wall) {
            const { turn } = stance.current
            spot.set(spot.x + Math.sin(turn) * 0.5, 0, spot.z + Math.cos(turn) * 0.5)
          }
          spot.y = levelAt(spot.x, spot.y, spot.z)
          found(spot)
        }),
      )

    /** How much of the frame's height one fills at a spot. */
    const shareAt = (spot: THREE.Vector3, tall: number) => {
      const shown = 2 * camera.position.distanceTo(spot) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
      return ((tall / shown) * canvas.clientHeight) / Math.max(1, view.photo?.frame.height ?? 1)
    }

    /** Puts one where feet can stand at a spot on the canvas, and goes up to it if it could hardly be made out there. */
    const putAt = (like: ChibiLike, x: number, y: number) =>
      footing(x, y, (spot) => {
        // In the sky.
        if (camera.position.distanceTo(spot) > camera.far * 0.9) return pickChibi(like)
        const at = [spot.x, spot.y, spot.z] as const
        const flat = view.flatness > 0.5
        const size = flat ? clamp(ON_SHEET.share / shareAt(spot, CHIBI_HEIGHT), 1, ON_SHEET.most) : like.size
        const tall = CHIBI_HEIGHT * size
        // It looks into the camera, as far as it was not turned away.
        const solid = like.solid && { ...like.solid, front: stance.current.turn }
        addChibi({ who: like.who, solid, pose: like.pose, flipped: like.flipped, size, at })
        focusOn(at, tall)
        const share = shareAt(spot, tall)
        if (!flat && (share < FILLS.least || share > FILLS.most)) closeUpOn(getCast().chosenId)
      })

    chibiStage.canStand = (x, y) => {
      const frame = view.photo?.frame
      if (!frame || document.elementFromPoint(x, y) !== canvas) return false
      const box = canvas.getBoundingClientRect()
      const left = x - box.left - frame.x
      const down = y - box.top - frame.y
      return left >= 0 && down >= 0 && left <= frame.width && down <= frame.height
    }

    chibiStage.facing = () => stance.current.turn

    chibiStage.put = (like, at) => {
      const frame = view.photo?.frame
      if (!frame) return
      const box = canvas.getBoundingClientRect()
      if (at) putAt(like, at.x - box.left, at.y - box.top)
      else putAt(like, frame.x + frame.width / 2, frame.y + frame.height * 0.7)
    }

    // Around the chosen one in staggered rows, as people stand for a picture: rather beside and behind it than before it.
    chibiStage.addGroup = (count) => {
      const { chibis: all, chosenId } = getCast()
      const chosen = all.find(({ id }) => id === chosenId)
      const frame = view.photo?.frame
      if (!chosen || !frame) return
      const { at, size } = chosen
      const { turn } = stance.current
      const { trees } = campusPlanting()
      const near = trees.filter((tree) => Math.hypot(tree.x - at[0], tree.z - at[2]) < 40 * size)
      const free: { at: Chibi['at']; cost: number }[] = []
      for (let row = -3; row <= 16; row++) {
        for (let place = -16; place <= 16; place++) {
          const across = (place + (row % 2 ? 0.5 : 0) + (Math.random() - 0.5) * 0.3) * APART_IN_GROUP.across * size
          const deep = (row + (Math.random() - 0.5) * 0.3) * APART_IN_GROUP.deep * size
          const x = at[0] + Math.cos(turn) * across - Math.sin(turn) * deep
          const z = at[2] - Math.sin(turn) * across - Math.cos(turn) * deep
          const { road, water, building } = sampleGround(...toMap(x, z))
          if (view.flatness < 0.5 && Math.min(road, water, building) < CLEAR) continue
          if (near.some((tree) => Math.hypot(tree.x - x, tree.z - z) < APART_IN_GROUP.tree)) continue
          if (all.some((other) => Math.hypot(other.at[0] - x, other.at[2] - z) < 0.45 * Math.max(size, other.size))) continue
          spot.set(x, at[1], z).project(camera)
          const left = ((spot.x * 0.5 + 0.5) * canvas.clientWidth - frame.x) / frame.width
          const down = ((0.5 - spot.y * 0.5) * canvas.clientHeight - frame.y) / frame.height
          const seen = spot.z < 1 && left > 0.04 && left < 0.96 && down > 0.1 && down < 0.98
          free.push({ at: [x, levelAt(x, at[1], z), z], cost: Math.hypot(across, deep) + (deep < 0 ? 4 * size : 0) + (seen ? 0 : 100 * size) })
        }
      }
      free.sort((a, b) => a.cost - b.cost)
      const first = Math.floor(Math.random() * POSES.length)
      const lead = Math.floor(Math.random() * WHO.length)
      addChibis(
        free.slice(0, count).map(({ at: place }, i) => ({
          who: WHO[(lead + i) % WHO.length].id,
          solid: chosen.solid && {
            ...withMove({ ...FIRST_SOLID, ...randomVariant() }, IN_GROUP[(first + i) % IN_GROUP.length].id),
            front: turn,
            turn: Math.round((Math.random() * 2 - 1) * GLANCE),
          },
          // Steps of 5 go through all twelve poses before one comes again.
          pose: POSES[(first + i * 5) % POSES.length].id,
          at: place,
          size,
          flipped: Math.random() < 0.5,
        })),
      )
    }

    chibiStage.tap = (x, y) => {
      const { chibis: all, chosenId, picked } = getCast()
      if (!chibiStage.mark) return false
      if (picked) {
        // At once, or a second tap would put another.
        pickChibi(null)
        putAt(picked, x, y)
        return true
      }
      const chosen = all.find(({ id }) => id === chosenId)
      if (!chosen) return false
      footing(x, y, (spot) => {
        const at = [spot.x, spot.y, spot.z] as const
        changeChibi(chosen.id, { at })
        focusOn(at, CHIBI_HEIGHT * chosen.size)
      })
      return true
    }

    /** Where the line of sight through a spot on the canvas meets a level. Null if it never does. */
    const onLevel = (x: number, y: number, level: number) => {
      const across = (x / canvas.clientWidth) * 2 - 1
      const up = 1 - (y / canvas.clientHeight) * 2
      const from = new THREE.Vector3(across, up, -1).applyMatrix4(unproject)
      const way = new THREE.Vector3(across, up, 1).applyMatrix4(unproject).sub(from)
      const along = (level - from.y) / way.y
      return along > 0 && along < 1 ? from.addScaledVector(way, along) : null
    }

    /** The one being dragged, and from where on the canvas its feet are held. */
    let held: { pointer: number; chibi: Chibi; x: number; y: number } | null = null
    const press = (event: PointerEvent) => {
      if (!chibiStage.mark || event.target !== canvas || !event.isPrimary || event.button !== 0) return
      // One that waits for a spot may stand right by another.
      if (getCast().picked) return
      const box = canvas.getBoundingClientRect()
      const x = event.clientX - box.left
      const y = event.clientY - box.top
      const chibi = getCast().chibis.find(({ id }) => id === chibiAt(x, y))
      const outline = chibi && outlines.get(chibi.id)
      if (!outline) return
      // Or the camera would turn with it.
      event.stopPropagation()
      chooseChibi(chibi.id)
      focusOn(chibi.at, CHIBI_HEIGHT * chibi.size)
      held = { pointer: event.pointerId, chibi, x: outline.x - event.clientX, y: outline.y - event.clientY }
    }
    const slide = (event: PointerEvent) => {
      if (!held || event.pointerId !== held.pointer) return
      const { chibi } = held
      const spot = onLevel(event.clientX + held.x, event.clientY + held.y, chibi.at[1])
      if (!spot) return
      const at = [spot.x, levelAt(spot.x, chibi.at[1], spot.z), spot.z] as const
      changeChibi(chibi.id, { at })
      focusOn(at, CHIBI_HEIGHT * chibi.size)
    }
    const lift = (event: PointerEvent) => {
      if (event.pointerId === held?.pointer) held = null
    }
    // On the window and on the way down, so that it is heard before the camera's controls.
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('pointermove', slide)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    return () => {
      chibiStage.canStand = chibiStage.put = chibiStage.addGroup = chibiStage.facing = chibiStage.tap = null
      closeUpOn(null)
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('pointermove', slide)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
    }
  }, [camera, canvas, invalidate, outlines, unproject, view])

  // Before the camera is tipped over: they stand upright in the world, whatever the tilt.
  useFrame(() => {
    camera.updateMatrixWorld()
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
    const steep = Math.asin(clamp(back.y, -1, 1))
    const lean = Math.max(0, (steep - STEEPEST) / (Math.PI / 2 - STEEPEST)) * LYING
    // Seen from above an upright cutout looks squat, so it is made taller by as much.
    stance.current = { turn: Math.atan2(back.x - up.x, back.z - up.z), lean, stretch: 1 / Math.cos(steep - lean) }
  }, 0.3)

  // Once the frame is drawn, with the camera as it was for it.
  useFrame(({ size }) => {
    unproject.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    outlines.clear()
    const { chosenId } = getCast()
    for (const [id, own] of cards) {
      const near = own.getWorldPosition(foot).distanceTo(camera.position)
      foot.project(camera)
      own.localToWorld(top.set(0, 1, 0)).project(camera)
      own.localToWorld(spot.set(0.5, 0, 0)).project(camera)
      if (foot.z > 1 || top.z > 1) continue
      const across = (from: THREE.Vector3, to: THREE.Vector3) => (to.x - from.x) * 0.5 * size.width
      const down = (from: THREE.Vector3, to: THREE.Vector3) => (from.y - to.y) * 0.5 * size.height
      const dx = across(foot, top)
      const dy = down(foot, top)
      const high = Math.max(1, Math.hypot(dx, dy))
      const wide = 2 * Math.hypot(across(foot, spot), down(foot, spot))
      const x = (foot.x * 0.5 + 0.5) * size.width
      const y = (0.5 - foot.y * 0.5) * size.height
      outlines.set(id, { x, y, midX: x + dx / 2, midY: y + dy / 2, upX: dx / high, upY: dy / high, high, wide, near })
    }
    // Those in 3D: all of the box that they are in.
    for (const [id, { box, matrix }] of rooms) {
      const near = foot.setFromMatrixPosition(matrix).distanceTo(camera.position)
      foot.project(camera)
      const seen = new THREE.Box2()
      let behind = foot.z > 1
      for (let corner = 0; corner < 8; corner++) {
        spot.set(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z).applyMatrix4(matrix).project(camera)
        behind ||= spot.z > 1
        seen.expandByPoint(new THREE.Vector2((spot.x * 0.5 + 0.5) * size.width, (0.5 - spot.y * 0.5) * size.height))
      }
      if (behind) continue
      const middle = seen.getCenter(new THREE.Vector2())
      const { x: wide, y: high } = seen.getSize(new THREE.Vector2())
      outlines.set(id, { x: (foot.x * 0.5 + 0.5) * size.width, y: (0.5 - foot.y * 0.5) * size.height, midX: middle.x, midY: middle.y, upX: 0, upY: -1, high, wide, near })
    }
    const { mark } = chibiStage
    if (!mark) return
    const outline = chosenId === null ? undefined : outlines.get(chosenId)
    mark.style.opacity = outline ? '1' : '0'
    if (!outline) return
    const { midX, midY, upX, upY, high, wide } = outline
    mark.style.width = `${wide}px`
    mark.style.height = `${high}px`
    mark.style.transform = `translate(${midX}px, ${midY}px) translate(-50%, -50%) rotate(${Math.atan2(upX, -upY)}rad)`
  }, 2)

  return (
    <>
      {chibis.map(
        (chibi) =>
          !chibi.solid && (
            // Each by itself, so that one whose picture is on its way hides nothing else.
            <Suspense key={chibi.id} fallback={null}>
              <Figure chibi={chibi} shade={shade} view={view} stance={stance} cards={cards} />
            </Suspense>
          ),
      )}
      <ChibiSolids chibis={solids} view={view} stance={stance} rooms={rooms} still={still} renderOrder={OVER_SHEET} />
    </>
  )
}
