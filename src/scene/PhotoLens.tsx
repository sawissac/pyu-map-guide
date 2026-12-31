import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from 'react'
import * as THREE from 'three'
import { chibiStage } from '../lib/chibis'
import { LONG_SIDE, type PhotoHandle, type PhotoNodes, type PhotoSettings } from '../lib/photo'
import { DRAG_LIMIT } from '../lib/space'
import type { View } from './view'

/** How quickly zoom, tilt and focus follow what is asked for. */
const FOLLOW = 10
/** How often the middle of the frame is measured while the focus is left to itself, in milliseconds. */
const MEASURE_EVERY = 250
/** Shares of its distance by which the middle has to change before the focus follows. */
const TOLERANCE = 0.02
/** Longest press that still counts as a tap, in milliseconds. */
const TAP = 500

const { damp, degToRad } = THREE.MathUtils
const point = new THREE.Vector3()

export type PhotoProps = {
  settings: PhotoSettings
  /** Whether the focus stays on the spot that was tapped. Otherwise it follows the middle of the frame. */
  locked: boolean
  onLock: () => void
  nodes: PhotoNodes
}

type PhotoLensProps = {
  ref: Ref<PhotoHandle>
  view: View
  /** Null outside photo mode. */
  photo: PhotoProps | null
  still: boolean
}

/** Photo mode's hold on the camera: its zoom and tilt, what it focuses on, and the picture it takes. */
export function PhotoLens({ ref, view, photo, still }: PhotoLensProps) {
  const camera = useThree((state) => state.camera)
  const canvas = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
  /** Where the focus is on its way to. */
  const goal = useRef(new THREE.Vector3())
  const measured = useRef(0)
  /** The tilt the camera has for this frame only, in radians. */
  const tipped = useRef(0)
  const on = photo !== null
  const settings = photo?.settings

  useImperativeHandle(
    ref,
    () => ({
      take: (size) =>
        new Promise((done) => {
          if (!view.photo) return done(null)
          view.photo.order = { longSide: LONG_SIDE[size], done }
          // A still map draws no frame unless asked.
          invalidate()
        }),
    }),
    [invalidate, view],
  )

  const holdOn = useEffectEvent((spot: THREE.Vector3) => {
    if (!photo?.locked) photo?.onLock()
    goal.current.copy(spot)
    invalidate()
  })

  useEffect(() => {
    if (!settings) return
    if (view.photo) view.photo.settings = settings
    else {
      goal.current.copy(view.focus)
      measured.current = 0
      view.photo = { settings, focus: view.focus.clone(), focusOn: (spot) => holdOn(spot), frame: { x: 0, y: 0, width: 1, height: 1 }, aim: null, order: null }
    }
    invalidate()
  }, [invalidate, settings, view])

  useEffect(() => {
    if (!on) return
    return () => {
      view.photo?.order?.done(null)
      view.photo = null
      invalidate()
    }
  }, [invalidate, on, view])

  const aimAt = (x: number, y: number) => {
    if (!view.photo) return
    view.photo.aim = {
      at: new THREE.Vector2(x, y),
      found: (spot) => {
        const away = camera.position.distanceTo(goal.current)
        if (spot.distanceTo(goal.current) < away * TOLERANCE) return
        goal.current.copy(spot)
        invalidate()
      },
    }
  }

  const focusOn = useEffectEvent((event: PointerEvent) => {
    const frame = view.photo?.frame
    if (!frame) return
    const box = canvas.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    if (x < frame.x || y < frame.y || x > frame.x + frame.width || y > frame.y + frame.height) return
    // While chibis are placed, a tap says where one goes.
    if (chibiStage.tap?.(x, y)) return
    photo?.onLock()
    aimAt(x, y)
    invalidate()
  })

  // A press that stays put picks what is in focus. One that travels aims the camera, as it does on the map.
  useEffect(() => {
    if (!on) return
    let start: PointerEvent | null = null
    const press = (event: PointerEvent) => {
      // A second finger makes it a pinch.
      start = event.isPrimary && event.button === 0 ? event : null
    }
    const lift = (event: PointerEvent) => {
      if (start && event.pointerId === start.pointerId && event.timeStamp - start.timeStamp < TAP) {
        if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) <= DRAG_LIMIT) focusOn(event)
      }
      start = null
    }
    const drop = () => {
      start = null
    }
    canvas.addEventListener('pointerdown', press)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', drop)
    return () => {
      canvas.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', drop)
    }
  }, [canvas, on])

  // Before CameraRig, which sets the lens.
  useFrame((_, delta) => {
    const step = Math.min(delta, 1 / 24)
    const towards = (from: number, to: number) => {
      if (from === to) return to
      invalidate()
      return still || Math.abs(from - to) < 0.002 ? to : damp(from, to, FOLLOW, step)
    }
    view.zoom = towards(view.zoom, settings?.zoom ?? 1)
    view.roll = towards(view.roll, settings?.roll ?? 0)
    if (!view.photo || !photo) return

    const { focus, frame } = view.photo
    const node = photo.nodes.frame.current
    if (node) {
      const box = canvas.getBoundingClientRect()
      const kept = node.getBoundingClientRect()
      Object.assign(frame, { x: kept.left - box.left, y: kept.top - box.top, width: kept.width, height: kept.height })
    }
    const now = performance.now()
    if (!photo.locked && !view.photo.aim && (still || now - measured.current > MEASURE_EVERY)) {
      measured.current = now
      const { x, y, width, height } = frame
      aimAt(x + width / 2, y + height / 2)
    }
    if (focus.distanceTo(goal.current) > 0.01) {
      focus.lerp(goal.current, still ? 1 : 1 - Math.exp(-FOLLOW * step))
      invalidate()
    }
  }, -1.5)

  // The camera is tipped only while the frame is drawn, as the controls would slide the map along the slant.
  useFrame(() => {
    tipped.current = degToRad(view.roll)
    if (tipped.current) camera.rotateZ(tipped.current)
  }, 0.4)

  useFrame(({ size }) => {
    const mark = photo?.nodes.focus.current
    if (mark && view.photo) {
      const { frame } = view.photo
      let x = frame.x + frame.width / 2
      let y = frame.y + frame.height / 2
      let seen = true
      if (photo.locked) {
        point.copy(goal.current).project(camera)
        x = (point.x * 0.5 + 0.5) * size.width
        y = (-point.y * 0.5 + 0.5) * size.height
        seen = point.z < 1 && x > frame.x && y > frame.y && x < frame.x + frame.width && y < frame.y + frame.height
      }
      mark.style.transform = `translate(${x}px, ${y}px)`
      mark.style.opacity = seen ? '1' : '0'
    }
    if (tipped.current) {
      camera.rotateZ(-tipped.current)
      camera.updateMatrixWorld()
    }
  }, 3)

  return null
}
