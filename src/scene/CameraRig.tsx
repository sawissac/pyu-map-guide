import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import * as THREE from 'three'
import { nearness, zoneAround, zoneHold, type Zone } from '../lib/focusZone'
import { frameCount } from '../lib/frameCount'
import { stopDownFor, verticalFov, type Lens } from '../lib/lens'
import { getShot, type DragMode, type ShotId } from '../lib/shots'
import { HANDHELD } from '../lib/frameRate'
import { pushOf, watchMoveKeys } from '../lib/moveKeys'
import { PHONE_WIDTH, WORLD_D, WORLD_W } from '../lib/space'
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
/** Where the opening move ends: the height of the picture, in world units. The counter beside the FPS shows it. */
const OPENING_SPAN = 88
/** Farthest the camera may back off. */
const MAX_DISTANCE = 720
/** Sky a tall screen may show beside the map's edge, so the tag of a building near it fits. In world units. */
const EDGE_ROOM = 24

/** Room a side panel and the buttons beside it take on the right, in CSS pixels. Matches --sheet-room in App.css. */
const PANEL_ROOM = 440
/** Share of a phone's height a route may fill, between the title and the folded panel. */
const PHONE_FREE = 0.52
/** How far above the middle of a phone's screen that gap lies, as a share of half its height. */
const PHONE_ROUTE_RISE = 0.1
/** The same for the smaller gap above the open list of places. */
const PHONE_LIST_RISE = 0.5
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
    // Room around the line for its labels, and beside it for the panel.
    w = Math.max(w, area.size.x * 1.24 + 30) / (1 - panelShare)
    h = Math.max(h, area.size.z * Math.sin(THREE.MathUtils.degToRad(shot.elevation)) * 1.25 + 22)
    if (width <= PHONE_WIDTH) h /= PHONE_FREE
  }
  // From above, fit the map into what the panel leaves free.
  if (shotId === 'above' && !portrait) w /= 1 - panelShare
  const distance = Math.min(MAX_DISTANCE, Math.max(w / (2 * halfV * aspect), h / (2 * halfV)))
  const target = new THREE.Vector3(0, 0, 0)
  let lens = shot.lens

  if (shotId === 'campus') target.set(portrait ? -MAIN_CAMPUS - 4 : -4, 0, 12)
  if (shotId === 'above') {
    // Slide towards the picked building, but not far past the edge of the map.
    const halfWidth = distance * halfV * aspect
    const limit = Math.max(0, WORLD_W / 2 + (portrait ? EDGE_ROOM : 0) - halfWidth * (1 - panelShare))
    const wanted = subject ? THREE.MathUtils.clamp(subject.centre.x, -limit, limit) : portrait ? -MAIN_CAMPUS : 0
    const x = wanted + panelShare * halfWidth
    // Past the edge, the limit on the controls' target would twist the view.
    target.x = Math.min(x, WORLD_W / 2)
  }
  if (shotId === 'route' && !area) {
    target.x = panelShare * distance * halfV * aspect
    if (width <= PHONE_WIDTH) target.set(-MAIN_CAMPUS - 24, 0, 14 + (PHONE_LIST_RISE * distance * halfV) / Math.sin(THREE.MathUtils.degToRad(shot.elevation)))
  }
  if (shotId === 'route' && area) {
    target.copy(area.centre)
    target.x += panelShare * distance * halfV * aspect
    if (width <= PHONE_WIDTH) target.z += (PHONE_ROUTE_RISE * distance * halfV) / Math.sin(THREE.MathUtils.degToRad(shot.elevation))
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

/** Height of the picture where the camera looks, in world units. */
const spanOf = (distance: number, fov: number) => 2 * distance * Math.tan(THREE.MathUtils.degToRad(fov) / 2)

/** The view the page opens with: the main campus from nearby. The whole campus shows once it is asked for. */
function openingPose(campus: Pose, aspect: number): Pose {
  const distance = OPENING_SPAN / spanOf(1, verticalFov(campus.lens.focalLength, aspect))
  return { ...campus, target: campus.target.clone().setX(-MAIN_CAMPUS - 4), distance }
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

/** How the map answers a drag. A finger's is short and quick, so it turns further and trails the hand less. */
const HANDLING = {
  mouse: { rotateSpeed: 0.5, dampingFactor: 0.08 },
  finger: { rotateSpeed: 0.75, dampingFactor: 0.22 },
}
/** How far two fingers must twist before the map turns with them, in radians. A pinch is never quite straight. */
const TWIST_START = 0.1
const UP = new THREE.Vector3(0, 1, 0)
/** How quickly the lens settles after a camera move is cut short. Higher is quicker. */
const SETTLE_SPEED = 4
/** How far a held key slides the map in a second, in heights of the picture, so it feels the same at any zoom. */
const KEY_SPEED = 0.7
/** How quickly that slide starts and stops. */
const KEY_GRIP = 9
/** How quickly the sharp zone comes and goes. */
const ZONE_SPEED = 6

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
  /** Whether the set can be seen yet. The opening move waits for it. */
  revealed: boolean
  onReframe: () => void
}

export function CameraRig({ view, shotId, buildingId, area, dragMode, take, still, revealed, onReframe }: CameraRigProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const canvas = useThree((state) => state.gl.domElement)
  const held = useRef(false)
  const keys = useRef(new Set<string>())
  /** Speed the keys give the map now, from 0 to 1, to the right and away from the viewer. */
  const glide = useRef(new THREE.Vector2())
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const move = useRef<Move | null>(null)
  /** Lens of the shot asked for last. */
  const lens = useRef<Lens | null>(null)
  /** Sharp zone of a close-up, with the picture height it was made for. */
  const zone = useRef<{ zone: Zone; span: number } | null>(null)
  /** Picture height of the close-up whose zone shows now. It may still be fading after another is asked for. */
  const zoneSpan = useRef(0)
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
    const subject = subjectFor(buildingId)
    const asked = poseFor(shotId, subject, area, size.width, aspect)
    // Until a view is asked for. Not behind the loading screen, which needs the whole set in the picture.
    const goal = take === 0 && revealed ? openingPose(asked, aspect) : asked
    lens.current = goal.lens
    zone.current =
      shotId === 'closeup' && subject
        ? { zone: zoneAround(subject.corners), span: spanOf(goal.distance, verticalFov(goal.lens.focalLength, aspect)) }
        : null
    const resized = lastTake.current === take
    lastTake.current = take

    if (!still && !opened.current && !revealed) {
      // Behind the loading screen, look at the whole set, so that all of it is loaded before anyone sees it.
      apply(goal)
    } else if (still || (resized && opened.current)) {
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
  }, [apply, area, aspect, buildingId, camera, invalidate, revealed, shotId, size.width, still, take, view])

  useEffect(() => {
    if (!revealed) return
    return watchMoveKeys(keys.current, () => {
      move.current = null
      onReframe()
      invalidate()
    })
  }, [invalidate, onReframe, revealed])

  // Two fingers turn the map as they would a sheet of paper. The controls only follow the point between them.
  useEffect(() => {
    const fingers = new Map<number, { x: number; y: number }>()
    let last = 0
    let twisted = 0
    let turning = false
    const angle = () => {
      const [a, b] = [...fingers.values()]
      return Math.atan2(b.y - a.y, b.x - a.x)
    }
    const press = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (fingers.size !== 2) return
      last = angle()
      twisted = 0
      turning = false
    }
    const slide = (event: PointerEvent) => {
      const finger = fingers.get(event.pointerId)
      if (!finger) return
      finger.x = event.clientX
      finger.y = event.clientY
      const target = controls.current?.target
      if (fingers.size !== 2 || !target) return
      const now = angle()
      // The short way round, past the half turn.
      const turn = THREE.MathUtils.euclideanModulo(now - last + Math.PI, 2 * Math.PI) - Math.PI
      last = now
      if (!turning) {
        twisted += turn
        turning = Math.abs(twisted) >= TWIST_START
        return
      }
      camera.position.sub(target).applyAxisAngle(UP, turn).add(target)
      camera.lookAt(target)
      invalidate()
    }
    const lift = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
    }
    canvas.addEventListener('pointerdown', press)
    window.addEventListener('pointermove', slide)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    return () => {
      canvas.removeEventListener('pointerdown', press)
      window.removeEventListener('pointermove', slide)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
    }
  }, [camera, canvas, invalidate])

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
      const [right, ahead] = pushOf(keys.current)
      const step = Math.min(delta, 1 / 24)
      const speed = glide.current
      speed.x = THREE.MathUtils.damp(speed.x, right, KEY_GRIP, step)
      speed.y = THREE.MathUtils.damp(speed.y, ahead, KEY_GRIP, step)
      if (right || ahead || speed.length() > 0.01) {
        const reach = step * KEY_SPEED * spanOf(camera.position.distanceTo(target), camera.fov)
        const azimuth = THREE.MathUtils.radToDeg(controls.current.getAzimuthalAngle())
        const slide = cameraRight(azimuth).multiplyScalar(speed.x * reach).addScaledVector(cameraRight(azimuth + 90), speed.y * reach)
        // Stop at the edge of the map, or the camera would go on without its target.
        slide.x = THREE.MathUtils.clamp(target.x + slide.x, -WORLD_W / 2, WORLD_W / 2) - target.x
        slide.z = THREE.MathUtils.clamp(target.z + slide.z, -WORLD_D / 2, WORLD_D / 2) - target.z
        target.add(slide)
        camera.position.add(slide)
        invalidate()
      } else {
        speed.set(0, 0)
      }
      target.x = THREE.MathUtils.clamp(target.x, -WORLD_W / 2, WORLD_W / 2)
      // On a phone, panels cover the lower half, so the map's near edge may come up from behind them.
      const spare = size.width > PHONE_WIDTH ? 0 : camera.position.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 0.6
      target.z = THREE.MathUtils.clamp(target.z, -WORLD_D / 2, WORLD_D / 2 + spare)
      view.focus.copy(target)

      // A drag or scroll can cut a camera move short. The lens still settles, or the blur of the move would stay.
      // It keeps its focal length, since changing that would zoom under the hand.
      const goal = lens.current
      if (goal && Math.abs(view.lens.tStop - goal.tStop) > 0.01) {
        const t = 1 - Math.exp(-Math.min(delta, 1 / 24) * SETTLE_SPEED)
        view.lens = { ...mixLens(view.lens, goal, t), focalLength: view.lens.focalLength }
        invalidate()
      }
    }

    const fov = verticalFov(view.lens.focalLength, aspect)
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }

    // The zone of another house has to fade before its own can show.
    const wanted = zone.current
    if (view.zone !== wanted?.zone && (still || view.zoneStrength < 0.02)) {
      view.zone = wanted?.zone ?? null
      zoneSpan.current = wanted?.span ?? 0
      view.zoneStrength = 0
    }
    const hold = wanted && view.zone === wanted.zone ? zoneHold(wanted.zone, camera, view.focus) : 0
    if (hold !== view.zoneStrength) {
      // The last bit is a jump, so that it ends at exactly 0 and the blur can be left out.
      const settled = still || Math.abs(hold - view.zoneStrength) < 0.002
      view.zoneStrength = settled ? hold : THREE.MathUtils.damp(view.zoneStrength, hold, ZONE_SPEED, Math.min(delta, 1 / 24))
      invalidate()
    }

    const span = spanOf(camera.position.distanceTo(view.focus), fov)
    frameCount.span = span
    // With no house picked, the whole map is tilt-shifted, from any distance.
    view.lensBlur = THREE.MathUtils.lerp(1, nearness(span, zoneSpan.current), view.zoneStrength)
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      mouseButtons={DRAG_BUTTONS[dragMode]}
      touches={DRAG_TOUCHES[dragMode]}
      enableDamping
      {...HANDLING[HANDHELD || size.width <= PHONE_WIDTH ? 'finger' : 'mouse']}
      zoomSpeed={0.6}
      screenSpacePanning={false}
      minDistance={48}
      maxDistance={MAX_DISTANCE}
      minPolarAngle={0.005}
      maxPolarAngle={1.42}
      onStart={() => {
        move.current = null
        held.current = true
        onReframe()
      }}
      // Only once it moves, so a press leaves the picture alone.
      onChange={() => {
        if (held.current) view.dragging = true
      }}
      onEnd={() => {
        held.current = false
        view.dragging = false
      }}
    />
  )
}
