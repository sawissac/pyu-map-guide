import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAddedPlots } from '../lib/campusData'
import { character } from '../lib/character'
import { getCast, type Chibi } from '../lib/chibis'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { sightOf, type Culler } from '../lib/culling'
import { HANDHELD } from '../lib/frameRate'
import { createTuft, levelFor, MOST_TUFTS, reachFor, sow, SQUARE, TUFT_DETAILS, type Level, type Sown, type TuftDetail } from '../lib/grass'
import { partyFloors, usePartyKey } from '../lib/parties'
import { PHONE_WIDTH } from '../lib/space'
import { clearOf } from './planted'
import type { View } from './view'

/**
 * Height of the picture, in world units, up to which there is grass. A phone's picture is tall and narrow, so it is still
 * close to the ground at a greater height.
 */
const GROWS_UP_TO = { wide: 40, phone: 120 }
/** Seconds the grass takes to grow, and to go, however fast the zoom goes past that height. It is there soon after a zoom in. */
const GROW_SECONDS = 0.35
const GO_SECONDS = 1.3
/** Once the picture is this many times that high, a tuft is a pixel or two, so it goes this many times as fast. */
const WELL_PAST = 1.2
const HURRY = 5
/** Shares of that time: until the ground is as smooth as the grass, and from when on the tufts come up. */
const SMOOTH = 0.4
const TUFTS_FROM = 0.3
/** Ground that it leaves beside a building that was added, in reference pixels. */
const ROOM = 5
/** And beside the stage of a party, in world units. */
const PARTY_ROOM = 0.1
/** Squares sown in one frame at least, and more for as long as this many milliseconds are not up, so that no frame takes long. */
const SOWN_AT_ONCE = 4
const SOWING_TIME = 8
/** Height the camera looks at while the character is on the ground, and once it is clear of the grass. */
const ON_GROUND = 1
const OFF_GROUND = 1.5

/** Every tuft of one detail that is drawn, in one draw call. */
function createLayer(detail: TuftDetail) {
  const tuft = createTuft(detail)
  const all = new THREE.InstancedBufferGeometry()
  all.setIndex(tuft.index)
  for (const name of ['position', 'normal', 'uv']) all.setAttribute(name, tuft.getAttribute(name))
  all.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(MOST_TUFTS * 4), 4).setUsage(THREE.DynamicDrawUsage))
  all.setAttribute('aOpen', new THREE.InstancedBufferAttribute(new Float32Array(MOST_TUFTS), 1).setUsage(THREE.DynamicDrawUsage))
  all.instanceCount = 0
  return all
}

const NOBODY: readonly Chibi[] = []
/** How far around its feet a chibi of size 1 treads the grass down, how much further it is lower, and how low it gets. */
const TREAD = { near: 0.25, far: 0.75, low: 0.22 }

/**
 * Puts squares into a layer. Where some of a square's tufts are left out, the others are larger, but not over an edge.
 * Around the feet of chibis they are small.
 */
function fill(layer: THREE.InstancedBufferGeometry, squares: { col: number; row: number; sown: Sown; quarters: Level['quarters'] }[], chibis: readonly Chibi[]) {
  const spots = layer.getAttribute('aSpot') as THREE.InstancedBufferAttribute
  const open = layer.getAttribute('aOpen') as THREE.InstancedBufferAttribute
  let count = 0
  for (const { col, row, sown, quarters } of squares) {
    const tufts = sown.ends[quarters - 1]
    if (count + tufts > MOST_TUFTS) break
    spots.array.set(sown.spots.subarray(0, tufts * 4), count * 4)
    open.array.set(sown.open.subarray(0, tufts), count)
    const larger = Math.sqrt(4 / quarters) - 1
    if (larger > 0) for (let i = 0; i < tufts; i++) spots.array[(count + i) * 4 + 3] *= 1 + larger * sown.inner[i]
    for (const { at, size } of chibis) {
      const near = TREAD.near * size
      const far = near + TREAD.far
      const off = Math.max(col * SQUARE - at[0], at[0] - (col + 1) * SQUARE, row * SQUARE - at[2], at[2] - (row + 1) * SQUARE)
      if (at[1] >= ON_GROUND || off > far) continue
      for (let i = 0; i < tufts; i++) {
        const slot = (count + i) * 4
        const away = Math.hypot(spots.array[slot] - at[0], spots.array[slot + 1] - at[2])
        if (away < far) spots.array[slot + 3] *= THREE.MathUtils.lerp(TREAD.low, 1, THREE.MathUtils.smoothstep(away, near, far))
      }
    }
    count += tufts
  }
  for (const [attribute, each] of [[spots, 4], [open, 1]] as const) {
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0, count * each)
    attribute.needsUpdate = true
  }
  layer.instanceCount = count
}

type GrassProps = {
  view: View
  culler: Culler
  /** Whether someone is out exploring, and so walks through the grass. */
  roaming: boolean
  /** Nothing moves by itself, so the grass is there or gone at once. */
  still: boolean
}

/** Painted grass on the lawn, only while the camera is close to the ground. */
export function Grass({ view, culler, roaming, still }: GrassProps) {
  const invalidate = useThree((state) => state.invalidate)
  const group = useRef<THREE.Group>(null)
  const plots = useAddedPlots()
  const parties = usePartyKey()
  /** How far the grass has come out, from 0 to 1, whether the last frame drew everything, and how far around it grows. */
  const grown = useRef({ share: 1, all: true, reach: 0 })
  /** Every square sown so far, by its column and row. Sown anew where a building was added, and when the parties change. */
  const field = useMemo(() => {
    const [free, covered] = [clearOf(plots, ROOM), partyFloors(PARTY_ROOM)]
    const clear = (spot: { x: number; z: number }) => free(spot) && !covered(spot.x, spot.z)
    return { clear, squares: new Map<string, Sown>(), drawn: '', seen: new THREE.Matrix4(), whole: false, feet: NOBODY }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [plots, parties])
  const layers = useMemo(() => ({ near: createLayer('near'), far: createLayer('far'), speck: createLayer('speck') }), [])
  const material = useMemo(() => {
    const clay = createClayMaterial({ variant: 'grass', roughness: 0.9, dent: 0.42 })
    clay.side = THREE.DoubleSide
    return clay
  }, [])

  // Once everything else has moved, as the culler has its span by then.
  useFrame(({ camera, size: screen }, delta) => {
    if (!group.current) return
    const now = grown.current
    const limit = GROWS_UP_TO[HANDHELD || screen.width <= PHONE_WIDTH ? 'phone' : 'wide']
    const growing = culler.span < limit
    const goal = growing ? 1 : 0
    if (now.share !== goal) {
      // At once when the loading screen lifts, since the view behind it was another.
      const seconds = growing ? GROW_SECONDS : culler.span > limit * WELL_PAST ? GO_SECONDS / HURRY : GO_SECONDS
      const step = still || now.all ? 1 : Math.min(delta, 1 / 20) / seconds
      now.share = goal > now.share ? Math.min(goal, now.share + step) : Math.max(goal, now.share - step)
      invalidate()
    }
    now.all = culler.span === 0
    const size = now.share * (1 - view.flatness)
    // The ground turns smooth first and rough again last, so tufts come and go without a trace.
    clayUniforms.uGrass.value = THREE.MathUtils.smoothstep(size, 0, SMOOTH)
    clayUniforms.uGrassUp.value = THREE.MathUtils.clamp((size - TUFTS_FROM) / (1 - TUFTS_FROM), 0, 1)
    group.current.visible = size > 0
    if (size === 0) return

    const { x, z } = view.focus
    // On its way out it spreads no further.
    const reach = growing ? reachFor(culler.span) : Math.min(now.reach, reachFor(culler.span))
    now.reach = reach
    clayUniforms.uGrassAround.value.set(x, z, reach)
    const pressed = roaming ? 1 - THREE.MathUtils.smoothstep(character.eye, ON_GROUND, OFF_GROUND) : 0
    clayUniforms.uGrassPress.value.set(character.x, character.z, pressed)

    // The wind and the character are the shader's work. Nothing needs sorting until the camera moves.
    const inSight = sightOf(camera)
    const sees = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // Chibis are only there in photo mode.
    const { chibis } = getCast()
    const feet = view.photo ? chibis : NOBODY
    if (field.whole && field.feet === feet && sees.equals(field.seen)) return
    field.seen.copy(sees)

    const middle = new THREE.Vector3()
    /** Height of the picture for each world unit from the camera. */
    const widening = 2 / camera.projectionMatrix.elements[5]
    const near: { col: number; row: number; key: string; away: number }[] = []
    for (let col = Math.floor((x - reach) / SQUARE); col * SQUARE < x + reach; col++) {
      for (let row = Math.floor((z - reach) / SQUARE); row * SQUARE < z + reach; row++) {
        middle.set((col + 0.5) * SQUARE, 0, (row + 0.5) * SQUARE)
        if (Math.hypot(middle.x - x, middle.z - z) > reach + SQUARE * 0.71 || !inSight(middle, SQUARE * 0.75)) continue
        near.push({ col, row, key: `${col},${row}`, away: middle.distanceTo(camera.position) })
      }
    }
    // The nearest first, so that they hide what is behind them before any work goes into that.
    near.sort((a, b) => a.away - b.away)

    let sown = 0
    const began = performance.now()
    const ready = near.flatMap(({ col, row, key, away }) => {
      let square = field.squares.get(key)
      if (!square) {
        if (!growing || (sown >= SOWN_AT_ONCE && performance.now() - began > SOWING_TIME)) return []
        sown += 1
        square = sow(col, row, field.clear)
        field.squares.set(key, square)
      }
      // By its near side, which shows most.
      return [{ key, col, row, sown: square, ...levelFor(Math.max(0, away - SQUARE / 2) * widening) }]
    })
    field.whole = !growing || ready.length === near.length
    if (!field.whole) invalidate()

    const drawn = ready.map(({ key, detail, quarters }) => `${key} ${detail} ${quarters}`).sort().join()
    if (drawn === field.drawn && field.feet === feet) return
    field.drawn = drawn
    field.feet = feet
    for (const detail of TUFT_DETAILS) fill(layers[detail], ready.filter((square) => square.detail === detail), feet)
  }, 0.6)

  useEffect(
    () => () => {
      clayUniforms.uGrass.value = clayUniforms.uGrassUp.value = 0
      for (const layer of Object.values(layers)) layer.dispose()
      material.dispose()
    },
    [layers, material],
  )

  // It casts no shadow, which would only darken the flat greens and be drawn twice more.
  return (
    <group ref={group}>
      {TUFT_DETAILS.map((detail) => (
        <mesh key={detail} geometry={layers[detail]} material={material} receiveShadow frustumCulled={false} />
      ))}
    </group>
  )
}
