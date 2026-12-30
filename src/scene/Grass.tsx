import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useAddedPlots } from '../lib/campusData'
import { character } from '../lib/character'
import { clayUniforms, createClayMaterial } from '../lib/clayMaterial'
import { growth, sightOf, type Culler } from '../lib/culling'
import { createTuft, levelFor, MOST_TUFTS, REACH, sow, SQUARE, type Level, type Sown, type TuftDetail } from '../lib/grass'
import { clearOf } from './planted'
import type { View } from './view'

/** Height of the picture, in world units, from which the grass shrinks, and at which it is gone. */
const SHRINK_FROM = 36
const GONE_AT = 40
/** Ground that it leaves beside a building that was added, in reference pixels. */
const ROOM = 5
/** Most squares sown in one frame, so that none takes long. */
const SOWN_AT_ONCE = 4
/** Height the camera looks at while the ball is on the ground, and once it is clear of the grass. */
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

/** Puts squares into a layer. Where some of a square's tufts are left out, the others are larger, but not over an edge. */
function fill(layer: THREE.InstancedBufferGeometry, squares: { sown: Sown; quarters: Level['quarters'] }[]) {
  const spots = layer.getAttribute('aSpot') as THREE.InstancedBufferAttribute
  const open = layer.getAttribute('aOpen') as THREE.InstancedBufferAttribute
  let count = 0
  for (const { sown, quarters } of squares) {
    const tufts = sown.ends[quarters - 1]
    if (count + tufts > MOST_TUFTS) break
    spots.array.set(sown.spots.subarray(0, tufts * 4), count * 4)
    open.array.set(sown.open.subarray(0, tufts), count)
    const larger = Math.sqrt(4 / quarters) - 1
    if (larger > 0) for (let i = 0; i < tufts; i++) spots.array[(count + i) * 4 + 3] *= 1 + larger * sown.inner[i]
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
}

/** Painted grass on the lawn, only while the camera is close to the ground. */
export function Grass({ view, culler, roaming }: GrassProps) {
  const invalidate = useThree((state) => state.invalidate)
  const group = useRef<THREE.Group>(null)
  const plots = useAddedPlots()
  /** Every square sown so far, by its column and row. Sown anew where a building was added. */
  const field = useMemo(() => ({ clear: clearOf(plots, ROOM), squares: new Map<string, Sown>(), drawn: '', seen: new THREE.Matrix4(), whole: false }), [plots])
  const layers = useMemo(() => ({ near: createLayer('near'), far: createLayer('far') }), [])
  const material = useMemo(() => {
    const clay = createClayMaterial({ variant: 'grass', roughness: 0.9, dent: 0.42 })
    clay.side = THREE.DoubleSide
    return clay
  }, [])

  // Once everything else has moved, as the culler has its span by then.
  useFrame(({ camera }) => {
    if (!group.current) return
    const size = growth(culler.span, SHRINK_FROM, GONE_AT) * (1 - view.flatness)
    clayUniforms.uGrass.value = size
    group.current.visible = size > 0
    if (size === 0) return

    const { x, z } = view.focus
    clayUniforms.uGrassAround.value.set(x, z, REACH)
    const pressed = roaming ? 1 - THREE.MathUtils.smoothstep(character.eye, ON_GROUND, OFF_GROUND) : 0
    clayUniforms.uGrassPress.value.set(character.x, character.z, pressed)

    // The wind and the ball are the shader's work. Nothing needs sorting until the camera moves.
    const inSight = sightOf(camera)
    const sees = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (field.whole && sees.equals(field.seen)) return
    field.seen.copy(sees)

    const middle = new THREE.Vector3()
    /** Height of the picture for each world unit from the camera. */
    const widening = 2 / camera.projectionMatrix.elements[5]
    const near: { col: number; row: number; key: string; away: number }[] = []
    for (let col = Math.floor((x - REACH) / SQUARE); col * SQUARE < x + REACH; col++) {
      for (let row = Math.floor((z - REACH) / SQUARE); row * SQUARE < z + REACH; row++) {
        middle.set((col + 0.5) * SQUARE, 0, (row + 0.5) * SQUARE)
        if (Math.hypot(middle.x - x, middle.z - z) > REACH + SQUARE * 0.71 || !inSight(middle, SQUARE * 0.75)) continue
        near.push({ col, row, key: `${col},${row}`, away: middle.distanceTo(camera.position) })
      }
    }
    // The nearest first, so that they hide what is behind them before any work goes into that.
    near.sort((a, b) => a.away - b.away)

    let sown = 0
    const ready = near.flatMap(({ col, row, key, away }) => {
      let square = field.squares.get(key)
      if (!square) {
        if (sown === SOWN_AT_ONCE) return []
        sown += 1
        square = sow(col, row, field.clear)
        field.squares.set(key, square)
      }
      // By its near side, which shows most.
      return [{ key, sown: square, ...levelFor(Math.max(0, away - SQUARE / 2) * widening) }]
    })
    field.whole = ready.length === near.length
    if (!field.whole) invalidate()

    const drawn = ready.map(({ key, detail, quarters }) => `${key} ${detail} ${quarters}`).sort().join()
    if (drawn === field.drawn) return
    field.drawn = drawn
    for (const detail of ['near', 'far'] as const) fill(layers[detail], ready.filter((square) => square.detail === detail))
  }, 0.6)

  useEffect(
    () => () => {
      clayUniforms.uGrass.value = 0
      layers.near.dispose()
      layers.far.dispose()
      material.dispose()
    },
    [layers, material],
  )

  // It casts no shadow, which would only darken the flat greens and be drawn twice more.
  return (
    <group ref={group}>
      <mesh geometry={layers.near} material={material} receiveShadow frustumCulled={false} />
      <mesh geometry={layers.far} material={material} receiveShadow frustumCulled={false} />
    </group>
  )
}
