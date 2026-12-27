import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import * as THREE from 'three'
import { stopDownFor, verticalFov, type Lens } from '../lib/lens'
import { getShot, type DragMode, type ShotId } from '../lib/shots'
import { WORLD_D, WORLD_W } from '../lib/space'
import { subjectFor, type Subject } from '../lib/subjects'
import type { View } from './view'

type Pose = {
  target: THREE.Vector3
  azimuth: number
  elevation: number
  distance: number
  lens: Lens
}

type Move = { from: Pose; to: Pose; elapsed: number; duration: number }

/** Area of the set that must stay in frame, in world units: [width, height]. */
const FRAMING: Record<ShotId, [number, number]> = {
  campus: [386, 200],
  closeup: [66, 36],
  // Leaves a margin for the floating title and buttons.
  above: [322, 226],
  route: [64, 44],
}

/** On a tall screen, crop into the sides and look down more, so the set fills the frame. */
const PORTRAIT_FRAMING: Record<ShotId, [number, number]> = {
  campus: [142, 150],
  closeup: [40, 60],
  above: [208, 190],
  route: [44, 60],
}
/** How far west of the middle the main campus lies, in world units. A tall screen has no room for the east side too. */
const MAIN_CAMPUS = 49
const PORTRAIT_LIFT = 16
/** Farthest the camera may back off. */
const MAX_DISTANCE = 720
/** Sky a tall screen may show beside the map's edge, so the tag of a building near it fits. In world units. */
const EDGE_ROOM = 24

/** Room a side panel and the buttons beside it take on the right, in CSS pixels. Matches --sheet-room in App.css. */
const PANEL_ROOM = 440
/** Up to this width the panel comes from below instead, and closes once a building is picked. */
const PHONE_WIDTH = 720
/** Share of a phone's height a route may fill, between the title and the panel that comes from below. */
const PHONE_FREE = 0.32
/** How far above the middle of a phone's screen that gap lies, as a share of half its height. */
const PHONE_RISE = 0.48
/** Width of the main campus on a phone while a place is being chosen, in world units. */
const PHONE_CAMPUS = 158

function cameraRight(azimuth: number) {
  const a = THREE.MathUtils.degToRad(azimuth)
  return new THREE.Vector3(Math.cos(a), 0, -Math.sin(a))
}

/** Ground a route covers: its middle, and its size in x and z. */
export type RouteArea = { centre: THREE.Vector3; size: THREE.Vector3 }

function poseFor(shotId: ShotId, subject: Subject | null, area: RouteArea | null, width: number, aspect: number): Pose {
  const shot = getShot(shotId)
  const halfV = Math.tan(THREE.MathUtils.degToRad(verticalFov(shot.lens.focalLength, aspect)) / 2)
  const portrait = aspect < 1
  const panelShare = width > PHONE_WIDTH ? PANEL_ROOM / width : 0
  let [w, h] = portrait ? PORTRAIT_FRAMING[shotId] : FRAMING[shotId]
  if (shotId === 'closeup' && subject) {
    // Long buildings need the camera further back.
    const room = Math.max(1, (subject.reach * (portrait ? 1.35 : 2.5)) / w)
    // An upright tablet has only half its width left beside the panel.
    w *= portrait ? room / (1 - panelShare) : room
    h *= room
  }
  if (shotId === 'route' && !area) {
    // Nothing to follow yet: the whole map beside the panel, or the main campus above a phone's sheet.
    // The near edge looks wider than the far one.
    w = width > PHONE_WIDTH ? (WORLD_W * 1.2) / (1 - panelShare) : PHONE_CAMPUS
    h = width > PHONE_WIDTH ? WORLD_D : 0
  }
  if (shotId === 'route' && area) {
    // Room around the line for its pin and labels, and beside it for the panel.
    w = Math.max(w, area.size.x * 1.24 + 30) / (1 - panelShare)
    h = Math.max(h, area.size.z * Math.sin(THREE.MathUtils.degToRad(shot.elevation)) * 1.25 + 22)
    if (width <= PHONE_WIDTH) h /= PHONE_FREE
  }
  // From above, fit the map into what the panel leaves free.
  if (shotId === 'above' && subject && !portrait) w /= 1 - panelShare
  const distance = Math.min(MAX_DISTANCE, Math.max(w / (2 * halfV * aspect), h / (2 * halfV)))
  const target = new THREE.Vector3(0, 0, 0)
  let lens = shot.lens

  if (shotId === 'campus') target.set(portrait ? -MAIN_CAMPUS - 4 : -4, 0, 12)
  if (shotId === 'above' && !subject && portrait) target.x = -MAIN_CAMPUS
  if (shotId === 'above' && subject) {
    // Slide towards the picked building, but not far past the edge of the map.
    const halfWidth = distance * halfV * aspect
    const limit = Math.max(0, WORLD_W / 2 + (portrait ? EDGE_ROOM : 0) - halfWidth * (1 - panelShare))
    const x = THREE.MathUtils.clamp(subject.centre.x, -limit, limit) + panelShare * halfWidth
    // Past the edge, the limit on the controls' target would twist the view.
    target.x = Math.min(x, WORLD_W / 2)
  }
  if (shotId === 'route' && !area) {
    target.x = panelShare * distance * halfV * aspect
    if (width <= PHONE_WIDTH) target.set(-MAIN_CAMPUS - 24, 0, 14 + (PHONE_RISE * distance * halfV) / Math.sin(THREE.MathUtils.degToRad(shot.elevation)))
  }
  if (shotId === 'route' && area) {
    target.copy(area.centre)
    target.x += panelShare * distance * halfV * aspect
    if (width <= PHONE_WIDTH) target.z += (PHONE_RISE * distance * halfV) / Math.sin(THREE.MathUtils.degToRad(shot.elevation))
  }
  if (shotId === 'closeup' && subject) {
    // Keep the building clear of the panel.
    const aside = Math.min(0.5 * panelShare, portrait ? 0.25 : 0.2)
    target.copy(subject.centre).addScaledVector(cameraRight(shot.azimuth), aside * distance * halfV * aspect * 2)
    const away = cameraRight(shot.azimuth + 90)
    const halfDepth = Math.max(...subject.corners.map((corner) => Math.abs(corner.clone().sub(subject.centre).dot(away))))
    lens = stopDownFor(lens, distance, halfDepth)
  }
  const elevation = portrait && shotId !== 'route' ? Math.min(shot.elevation + PORTRAIT_LIFT, 89.5) : shot.elevation
  return { target, azimuth: shot.azimuth, elevation, distance, lens }
}

function readPose(camera: THREE.PerspectiveCamera, target: THREE.Vector3, lens: Lens): Pose {
  const offset = camera.position.clone().sub(target)
  const distance = offset.length()
  return {
    target: target.clone(),
    azimuth: THREE.MathUtils.radToDeg(Math.atan2(offset.x, offset.z)),
    elevation: THREE.MathUtils.radToDeg(Math.asin(offset.y / distance)),
    distance,
    lens: { ...lens },
  }
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

function mixLens(a: Lens, b: Lens, t: number): Lens {
  const mix = (key: keyof Lens) => THREE.MathUtils.lerp(a[key], b[key], t)
  return {
    focalLength: mix('focalLength'),
    tStop: mix('tStop'),
    iso: mix('iso'),
    shutter: mix('shutter'),
    diffusion: mix('diffusion'),
    exposure: mix('exposure'),
    tilt: mix('tilt'),
  }
}

/** The other button, or a second finger, does the other thing. */
const DRAG_BUTTONS = {
  rotate: { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN },
  move: { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE },
}
const DRAG_TOUCHES = {
  rotate: { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN },
  move: { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE },
}

type CameraRigProps = {
  view: View
  shotId: ShotId
  buildingId: string | null
  area: RouteArea | null
  dragMode: DragMode
  /** Changes whenever a shot is asked for, even the current one. */
  take: number
  /** Cut between shots instead of travelling. */
  still: boolean
  onReframe: () => void
}

export function CameraRig({ view, shotId, buildingId, area, dragMode, take, still, onReframe }: CameraRigProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const move = useRef<Move | null>(null)
  const opened = useRef(false)
  const lastTake = useRef(-1)
  const aspect = size.width / Math.max(1, size.height)

  const apply = useMemo(
    () => (pose: Pose) => {
      const az = THREE.MathUtils.degToRad(pose.azimuth)
      const el = THREE.MathUtils.degToRad(pose.elevation)
      camera.position.set(
        pose.target.x + Math.sin(az) * Math.cos(el) * pose.distance,
        pose.target.y + Math.sin(el) * pose.distance,
        pose.target.z + Math.cos(az) * Math.cos(el) * pose.distance,
      )
      camera.lookAt(pose.target)
      view.lens = pose.lens
      view.focus.copy(pose.target)
      controls.current?.target.copy(pose.target)
    },
    [camera, view],
  )

  useEffect(() => {
    const goal = poseFor(shotId, subjectFor(buildingId), area, size.width, aspect)
    const resized = lastTake.current === take
    lastTake.current = take

    if (still || resized) {
      // A resize, or a viewer who prefers no camera moves: cut straight there.
      move.current = null
      opened.current = true
      apply(goal)
    } else if (!opened.current) {
      opened.current = true
      const from: Pose = {
        ...goal,
        azimuth: goal.azimuth - 24,
        elevation: 17,
        distance: goal.distance * 0.5,
        lens: { ...goal.lens, focalLength: 85, tStop: 1.8 },
      }
      apply(from)
      move.current = { from, to: goal, elapsed: 0, duration: 3.2 }
    } else {
      const target = controls.current?.target ?? view.focus
      const from = readPose(camera, target, view.lens)
      // Take the short way round.
      from.azimuth = goal.azimuth + THREE.MathUtils.euclideanModulo(from.azimuth - goal.azimuth + 180, 360) - 180
      move.current = { from, to: goal, elapsed: 0, duration: 1.7 }
    }
    invalidate()
  }, [apply, area, aspect, buildingId, camera, invalidate, shotId, size.width, still, take, view])

  useFrame((_, delta) => {
    const current = move.current
    if (current) {
      current.elapsed += Math.min(delta, 1 / 24)
      const t = ease(Math.min(1, current.elapsed / current.duration))
      const { from, to } = current
      apply({
        target: from.target.clone().lerp(to.target, t),
        azimuth: THREE.MathUtils.lerp(from.azimuth, to.azimuth, t),
        elevation: THREE.MathUtils.lerp(from.elevation, to.elevation, t),
        distance: THREE.MathUtils.lerp(from.distance, to.distance, t),
        lens: mixLens(from.lens, to.lens, t),
      })
      if (current.elapsed >= current.duration) move.current = null
      invalidate()
    } else if (controls.current) {
      const { target } = controls.current
      target.x = THREE.MathUtils.clamp(target.x, -WORLD_W / 2, WORLD_W / 2)
      target.z = THREE.MathUtils.clamp(target.z, -WORLD_D / 2, WORLD_D / 2)
      view.focus.copy(target)
    }

    const fov = verticalFov(view.lens.focalLength, aspect)
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      mouseButtons={DRAG_BUTTONS[dragMode]}
      touches={DRAG_TOUCHES[dragMode]}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.5}
      zoomSpeed={0.6}
      screenSpacePanning={false}
      minDistance={48}
      maxDistance={MAX_DISTANCE}
      minPolarAngle={0.005}
      maxPolarAngle={1.42}
      onStart={() => {
        move.current = null
        onReframe()
      }}
    />
  )
}
