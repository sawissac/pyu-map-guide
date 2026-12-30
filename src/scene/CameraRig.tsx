import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useImperativeHandle, useMemo, useRef, type ComponentRef, type Ref } from 'react'
import * as THREE from 'three'
import { clayUniforms } from '../lib/clayMaterial'
import { character } from '../lib/character'
import { nearness, zoneAround, zoneHold, type Zone } from '../lib/focusZone'
import { frameCount } from '../lib/frameCount'
import { stopDownBy, stopDownFor, verticalFov, type Lens } from '../lib/lens'
import { getShot, type DragMode, type ShotId } from '../lib/shots'
import { HANDHELD } from '../lib/frameRate'
import { wallTop } from '../lib/obstacles'
import { pushOf, watchMoveKeys } from '../lib/moveKeys'
import { PANEL_ROOM, PHONE_WIDTH, WORLD_D, WORLD_W } from '../lib/space'
import { subjectFor, type Subject } from '../lib/subjects'
import type { CameraHandle, View } from './view'

type Pose = {
  target: THREE.Vector3
  azimuth: number
  elevation: number
  distance: number
  lens: Lens
}

/** The view of the model that the flat map was opened from, and what was asked for then. */
type Before = { pose: Pose; shotId: ShotId; buildingId: string | null }

type Move = { from: Pose; to: Pose; elapsed: number; duration: number }

/** Area of the set that must stay in frame, in world units: [width, height]. */
const FRAMING: Record<ShotId, [number, number]> = {
  campus: [386, 200],
  closeup: [66, 36],
  // Leaves a margin for the floating title and buttons.
  above: [322, 226],
  route: [64, 44],
  flat: [64, 44],
}

/** On a tall screen, crop into the sides and look down more, so the set fills the frame. */
const PORTRAIT_FRAMING: Record<ShotId, [number, number]> = {
  campus: [142, 150],
  closeup: [40, 60],
  above: [208, 190],
  route: [44, 60],
  flat: [44, 60],
}
/** How far west of the middle the main campus lies, in world units. A tall screen has no room for the east side too. */
const MAIN_CAMPUS = 49
const PORTRAIT_LIFT = 16
/** Where the opening move ends: the height of the picture, in world units. The counter beside the FPS shows it. */
const OPENING_SPAN = 88
/** Farthest and nearest the camera may stand. */
const MAX_DISTANCE = 720
const MIN_DISTANCE = 48
/** How long one press of a zoom button takes, in seconds. */
const ZOOM_SECONDS = 0.4
/** Sky a tall screen may show beside the map's edge, so the tag of a building near it fits. In world units. */
const EDGE_ROOM = 24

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
  // The flat map is framed as a route is, only from straight above.
  const routed = shotId === 'route' || shotId === 'flat'
  const azimuth = (shotId === 'closeup' ? subject?.azimuth : undefined) ?? shot.azimuth
  const halfV = Math.tan(THREE.MathUtils.degToRad(verticalFov(shot.lens.focalLength, aspect)) / 2)
  const portrait = aspect < 1
  const panelShare = width > PHONE_WIDTH ? PANEL_ROOM / width : 0
  let [w, h] = portrait ? PORTRAIT_FRAMING[shotId] : FRAMING[shotId]
  if (shotId === 'closeup' && subject) {
    // Long buildings need the camera further back, and small ones let it come nearer.
    const room = Math.max(subject.nearest ?? 1, (subject.reach * (portrait ? 1.35 : 2.5)) / w)
    // An upright tablet has only half its width left beside the panel.
    w *= portrait && !subject.alone ? room / (1 - panelShare) : room
    h *= room
  }
  if (routed && !area) {
    // Nothing to follow yet: the whole map beside the panel, or the main campus above a phone's sheet.
    // The near edge looks wider than the far one.
    w = width > PHONE_WIDTH ? (WORLD_W * 1.2) / (1 - panelShare) : PHONE_CAMPUS
    h = width > PHONE_WIDTH ? WORLD_D : 0
  }
  if (routed && area) {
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
  if (routed && !area) {
    target.x = panelShare * distance * halfV * aspect
    if (width <= PHONE_WIDTH) target.set(-MAIN_CAMPUS - 24, 0, 14 + (PHONE_LIST_RISE * distance * halfV) / Math.sin(THREE.MathUtils.degToRad(shot.elevation)))
  }
  if (routed && area) {
    target.copy(area.centre)
    target.x += panelShare * distance * halfV * aspect
    if (width <= PHONE_WIDTH) target.z += (PHONE_ROUTE_RISE * distance * halfV) / Math.sin(THREE.MathUtils.degToRad(shot.elevation))
  }
  if (shotId === 'closeup' && subject) {
    // Keep the building clear of the panel.
    const aside = subject.alone ? 0 : Math.min(0.5 * panelShare, portrait ? 0.25 : 0.2)
    target.copy(subject.centre).addScaledVector(cameraRight(azimuth), aside * distance * halfV * aspect * 2)
    const away = cameraRight(azimuth + 90)
    const halfDepth = Math.max(...subject.corners.map((corner) => Math.abs(corner.clone().sub(subject.centre).dot(away))))
    lens = stopDownFor(lens, distance, halfDepth)
  }
  const elevation = portrait && shotId !== 'route' ? Math.min(shot.elevation + PORTRAIT_LIFT, 89.5) : shot.elevation
  return { target, azimuth, elevation, distance, lens }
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
/** The flat map only slides and zooms, so that north stays up. */
const FLAT_BUTTONS = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
const FLAT_TOUCHES = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }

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

/** The lens behind the ball: wider, and sharp most of the way. No shutter, whose smear would shake what moves along. */
const ROAM_LENS: Lens = { focalLength: 35, tStop: 8, iso: 100, shutter: 0, diffusion: 0.12, exposure: 1.18, tilt: 0 }
/** Share of that lens's blur that shows: enough to set the ball off from the distance, with the way ahead still clear. */
const ROAM_BLUR = 0.1
/** How the camera starts behind the ball: degrees above it, and world units back. */
const BEHIND = { pitch: 22, distance: 10 }
const PITCH: [number, number] = [8, 70]
const REACH: [number, number] = [6, 34]
/** Degrees the view turns and tips for each pixel dragged. */
const DRAG = { turn: 0.2, pitch: 0.12 }
/** The near plane, for the map and for close behind the ball. */
const NEAR = { map: 5, roam: 0.5 }
/** The far plane for the map, where the whole set is in sight. */
const FAR = 1600
/**
 * How far behind the ball the camera sees past it, in world units. Nothing further off is drawn, which spares the
 * machine, and haze thickening from `clear` on hides where it ends.
 */
const SIGHT = { clear: 20, end: 45 }
/** The haze, by day and by night, in the colours of the wall behind the set. */
const HAZE = { day: new THREE.Color().setRGB(0.12, 0.17, 0.18), night: new THREE.Color().setRGB(0.015, 0.028, 0.042) }
/** Where haze starts while there is none: past anything there is. It stays in place, so no shader is rebuilt. */
const NO_HAZE = 1e5
/** Backed against a wall, the camera tips up until it can stand this far off, in steps of this many degrees. */
const ROOM = { reach: 6, step: 8, steepest: 78 }
/** Where tipping up is not enough, it goes round to a side that is open: degrees, the nearest to behind first. */
const SWINGS = [40, -40, 80, -80, 130, -130, 180]
/** How quickly it goes round, and comes back behind. */
const SWING_EASE = 4

/** How far back the camera can go before a building comes between it and the ball. */
function clearReach(from: THREE.Vector3, azimuth: number, elevation: number, distance: number) {
  const a = THREE.MathUtils.degToRad(azimuth)
  const e = THREE.MathUtils.degToRad(elevation)
  for (let along = 0.4; along < distance; along += 0.3) {
    const flat = along * Math.cos(e)
    if (from.y + along * Math.sin(e) < wallTop(from.x + Math.sin(a) * flat, from.z + Math.cos(a) * flat)) return Math.max(1.5, along - 0.3)
  }
  return distance
}

/**
 * Where the camera can stand: as asked, or higher up and nearer where a wall is in the way, or `swing` degrees round
 * from behind where that still leaves no room. The side it went to `last` is tried first, so it does not dither.
 */
function clearSpot(from: THREE.Vector3, azimuth: number, pitch: number, distance: number, last: number) {
  const enough = Math.min(distance, ROOM.reach)
  for (const swing of [0, last, ...SWINGS]) {
    let elevation = pitch
    let reach = clearReach(from, azimuth + swing, elevation, distance)
    while (reach < enough && elevation < ROOM.steepest) {
      elevation = Math.min(ROOM.steepest, elevation + ROOM.step)
      reach = clearReach(from, azimuth + swing, elevation, distance)
    }
    if (reach >= enough) return { swing, elevation, distance: reach }
  }
  // Shut in all round. Better up above and behind than pressed against the ball.
  return { swing: 0, elevation: ROOM.steepest, distance: enough }
}

type CameraRigProps = {
  ref: Ref<CameraHandle>
  view: View
  shotId: ShotId
  buildingId: string | null
  area: RouteArea | null
  dragMode: DragMode
  /** Changes whenever a shot is asked for, even the current one. */
  take: number
  /** Cut between shots instead of travelling. */
  still: boolean
  /** Whether the camera follows the ball. */
  roaming: boolean
  /** Whether the set can be seen yet. The opening move waits for it. */
  revealed: boolean
  onReframe: () => void
}

export function CameraRig({ ref, view, shotId, buildingId, area, dragMode, take, still, roaming, revealed, onReframe }: CameraRigProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const canvas = useThree((state) => state.gl.domElement)
  const scene = useThree((state) => state.scene)
  const held = useRef(false)
  const keys = useRef(new Set<string>())
  /** Speed the keys give the map now, from 0 to 1, to the right and away from the viewer. */
  const glide = useRef(new THREE.Vector2())
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const move = useRef<Move | null>(null)
  /** Lens of the shot asked for last. */
  const lens = useRef<Lens | null>(null)
  /** Sharp zone of a close-up, with the picture height and the distance it was made for. */
  const zone = useRef<{ zone: Zone; span: number; distance: number } | null>(null)
  /** Picture height of the close-up whose zone shows now. It may still be fading after another is asked for. */
  const zoneSpan = useRef(0)
  const opened = useRef(false)
  const before = useRef<Before | null>(null)
  /** How the viewer looks around the ball. */
  const look = useRef({ pitch: BEHIND.pitch, distance: BEHIND.distance, swing: 0, side: 0 })
  /** The camera on its way to its place behind the ball. */
  const follow = useRef<(Pose & { age: number }) | null>(null)
  /** What the camera answered last: the request, the size of the window, and whether the set could be seen. */
  const answered = useRef({ take: -1, shotId, buildingId, width: 0, height: 0, revealed: false })
  const flat = shotId === 'flat'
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

  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (factor) => {
        const from = readPose(camera, controls.current?.target ?? view.focus, view.lens)
        const distance = THREE.MathUtils.clamp(from.distance / factor, MIN_DISTANCE, MAX_DISTANCE)
        move.current = { from, to: { ...from, distance }, elapsed: 0, duration: still ? 1 / 1000 : ZOOM_SECONDS }
        onReframe()
        invalidate()
      },
    }),
    [camera, invalidate, onReframe, still, view],
  )

  useEffect(() => {
    scene.fog = new THREE.Fog(0, NO_HAZE, NO_HAZE * 2)
    return () => {
      scene.fog = null
    }
  }, [scene])

  useEffect(() => {
    if (roaming) {
      before.current = null
      return
    }
    const subject = subjectFor(buildingId)
    const asked = poseFor(shotId, subject, area, size.width, aspect)
    // Until a view is asked for. Not behind the loading screen, which needs the whole set in the picture.
    // The flat map always opens fitted, as it is there to be read as a whole.
    const fitted = take === 0 && revealed && shotId !== 'flat' ? openingPose(asked, aspect) : asked
    const last = answered.current
    const sized = last.width === size.width && last.height === size.height
    if (!sized) before.current = null
    // Back from the flat map, the model shows as it was left, unless something else was picked meanwhile. A walk may
    // have changed, so it is framed anew.
    const left = before.current
    const back = left && last.shotId === 'flat' && shotId !== 'flat' && shotId !== 'route' && left.shotId === shotId && left.buildingId === buildingId
    const goal = back ? left.pose : fitted
    const lastLens = lens.current ?? view.lens
    lens.current = goal.lens
    zone.current =
      shotId === 'closeup' && subject
        ? { zone: zoneAround(subject.corners), span: spanOf(fitted.distance, verticalFov(fitted.lens.focalLength, aspect)), distance: fitted.distance }
        : null
    // The loading screen lifting counts too, since the opening view is another than the one behind it.
    const called = last.take !== take || last.shotId !== shotId || last.revealed !== revealed
    const resized = !called && !sized
    if (shotId === 'flat' && last.shotId !== 'flat' && opened.current) {
      // Where the camera was going counts, if it was still on its way.
      const pose = move.current?.to ?? { ...readPose(camera, controls.current?.target ?? view.focus, view.lens), lens: lastLens }
      before.current = { pose, shotId: last.shotId, buildingId: last.buildingId }
    }
    answered.current = { take, shotId, buildingId, width: size.width, height: size.height, revealed }

    if (!still && !opened.current && !revealed) {
      // Behind the loading screen, look at the whole set, so that all of it is loaded before anyone sees it.
      apply(goal)
    } else if (still ? called || resized || !opened.current : resized && opened.current) {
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
    } else if (called) {
      // Only when a view is asked for. A route turned round or cleared leaves the map where the viewer has it.
      const target = controls.current?.target ?? view.focus
      const from = readPose(camera, target, view.lens)
      // Take the short way round.
      from.azimuth = goal.azimuth + THREE.MathUtils.euclideanModulo(from.azimuth - goal.azimuth + 180, 360) - 180
      move.current = { from, to: goal, elapsed: 0, duration: 1.7 }
    }
    invalidate()
  }, [apply, area, aspect, buildingId, camera, invalidate, revealed, roaming, shotId, size.height, size.width, still, take, view])

  // Behind the ball, a drag with the button held, or with a finger, turns and tips the view. The wheel or two fingers
  // go nearer and further. A mouse that only moves does nothing.
  useEffect(() => {
    if (!roaming) return
    move.current = null
    follow.current = null
    look.current = { ...BEHIND, swing: 0, side: 0 }
    camera.near = NEAR.roam
    camera.updateProjectionMatrix()
    view.dragging = false

    const fingers = new Map<number, { x: number; y: number }>()
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return Math.hypot(b.x - a.x, b.y - a.y)
    }
    const further = (by: number) => {
      look.current.distance = THREE.MathUtils.clamp(look.current.distance * by, ...REACH)
      invalidate()
    }
    const press = (event: PointerEvent) => {
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    const slide = (event: PointerEvent) => {
      // A button let go where no release was heard.
      if (!event.buttons) fingers.delete(event.pointerId)
      const finger = fingers.get(event.pointerId)
      if (!finger) return
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y]
      const before = fingers.size === 2 ? spread() : 0
      finger.x = event.clientX
      finger.y = event.clientY
      if (before) return further(before / Math.max(1, spread()))
      // The ball turns with the view, so that ahead stays ahead.
      character.heading -= THREE.MathUtils.degToRad(dx * DRAG.turn)
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + dy * DRAG.pitch, ...PITCH)
      invalidate()
    }
    const lift = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      further(Math.exp(event.deltaY * 0.0012))
    }
    canvas.addEventListener('pointerdown', press)
    canvas.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('pointermove', slide)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    return () => {
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('pointermove', slide)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
      camera.near = NEAR.map
      camera.far = FAR
      camera.updateProjectionMatrix()
      const haze = scene.fog as THREE.Fog | null
      if (haze) [haze.near, haze.far] = [NO_HAZE, NO_HAZE * 2]
    }
  }, [camera, canvas, invalidate, roaming, scene, view])

  useEffect(() => {
    // Behind the ball, the keys roll it instead.
    if (!revealed || roaming) return
    keys.current.clear()
    glide.current.set(0, 0)
    return watchMoveKeys(keys.current, () => {
      move.current = null
      onReframe()
      invalidate()
    })
  }, [invalidate, onReframe, revealed, roaming])

  // Two fingers turn the map as they would a sheet of paper. The controls only follow the point between them.
  useEffect(() => {
    if (roaming || flat) return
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
  }, [camera, canvas, flat, invalidate, roaming])

  /** Keeps the camera behind the ball and a little above it. */
  const chase = (delta: number) => {
    const step = Math.min(delta, 1 / 24)
    const swung = look.current
    const behind = THREE.MathUtils.radToDeg(character.heading)
    const target = new THREE.Vector3(character.x, character.eye, character.z)
    const spot = clearSpot(target, behind, swung.pitch, swung.distance, swung.side)
    swung.side = spot.swing
    swung.swing = still ? spot.swing : THREE.MathUtils.damp(swung.swing, spot.swing, SWING_EASE, step)
    if (Math.abs(swung.swing - spot.swing) > 0.1) invalidate()
    const azimuth = behind + swung.swing

    follow.current ??= { ...readPose(camera, controls.current?.target ?? view.focus, view.lens), age: 0 }
    const now = follow.current
    now.age += step
    // Gently at first, on the way down from the map, then close behind.
    const t = still ? 1 : 1 - Math.exp(-step * THREE.MathUtils.lerp(2.5, 7, Math.min(1, now.age / 1.5)))
    // Once there, it holds the ball and the heading exactly. Trailing them by uneven frames would make the ball judder.
    const hold = now.age > 1.5 ? 1 : t
    const turn = THREE.MathUtils.euclideanModulo(azimuth - now.azimuth + 180, 360) - 180
    const unsettled = Math.abs(turn) + now.target.distanceTo(target) + Math.abs(spot.distance - now.distance) + Math.abs(spot.elevation - now.elevation)
    now.target.lerp(target, hold)
    now.azimuth += turn * hold
    // Rising over a wall and backing off again go gently. Ducking in front of one cannot wait.
    const gently = still ? 1 : t * 0.5
    now.elevation = THREE.MathUtils.lerp(now.elevation, spot.elevation, gently)
    now.distance = THREE.MathUtils.lerp(now.distance, spot.distance, spot.distance < now.distance ? t : gently)
    now.lens = mixLens(now.lens, ROAM_LENS, t)
    apply(now)
    if (unsettled > 0.01) invalidate()

    // Far off while the camera is still high on its way down, so the haze closes in as it arrives.
    const haze = scene.fog as THREE.Fog
    haze.color.lerpColors(HAZE.day, HAZE.night, clayUniforms.uNight.value)
    // Higher up, there is further to look.
    const higher = Math.max(0, character.eye - 1) * 2
    haze.near = now.distance + SIGHT.clear + higher
    haze.far = now.distance + SIGHT.end + higher
    if (Math.abs(camera.far - haze.far) > 0.5) {
      camera.far = haze.far
      camera.updateProjectionMatrix()
    }

    const fov = verticalFov(view.lens.focalLength, aspect)
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    view.zone = null
    view.zoneStrength = 0
    view.lensBlur = ROAM_BLUR
    frameCount.span = spanOf(now.distance, fov)
  }

  useFrame((_, delta) => {
    if (roaming) return chase(delta)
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
      // Closer to a picked house than its close-up, the lens stops down further, or its walls would go soft.
      const closer = zone.current ? Math.max(1, zone.current.distance / camera.position.distanceTo(target)) : 1
      const goal = lens.current && stopDownBy(lens.current, THREE.MathUtils.lerp(1, closer, view.zoneStrength))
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
      enabled={!roaming}
      mouseButtons={flat ? FLAT_BUTTONS : DRAG_BUTTONS[dragMode]}
      touches={flat ? FLAT_TOUCHES : DRAG_TOUCHES[dragMode]}
      enableRotate={!flat}
      enableDamping
      {...HANDLING[HANDHELD || size.width <= PHONE_WIDTH ? 'finger' : 'mouse']}
      zoomSpeed={0.6}
      screenSpacePanning={false}
      minDistance={MIN_DISTANCE}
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
