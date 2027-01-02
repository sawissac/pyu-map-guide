import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { cameraRight, mixLens, NEAR, nearTurn, readPose, ROAM_BLUR, ROAM_LENS, setFov, setNear, spanOf, towardsCamera, type Pose } from '../lib/cameraPose'
import { CHIBI_HEIGHT, useCloseUp, type Chibi } from '../lib/chibis'
import { clayUniforms } from '../lib/clayMaterial'
import { BELOW, riseOver } from '../lib/followCamera'
import { frameCount } from '../lib/frameCount'
import { verticalFov, type Lens } from '../lib/lens'
import { pushOf, watchMoveKeys } from '../lib/moveKeys'
import { wallTop } from '../lib/obstacles'
import { DRAG_LIMIT, WORLD_D, WORLD_W } from '../lib/space'
import { pixelsDown, watchTrackpad } from '../lib/trackpad'
import type { View } from './view'

/** Up close to a chibi: how much of the frame's height it fills, and how many degrees above it the camera is. */
const CLOSE = { share: 0.5, pitch: 18 }
/** How near the camera gets to anything, and how far it goes, in world units. On the flat map there is less to see. */
const NEAREST = { model: 0.6, flat: 5 }
const FARTHEST = 720
/** Degrees above what it looks at. Below 0 it looks up. */
const PITCH: [number, number] = [-35, 89]
/** Degrees the view turns and tips for each pixel dragged. */
const DRAG = { turn: 0.2, pitch: 0.16 }
/** How many times further one pixel of a wheel goes, as an exponent. */
const WHEEL = 0.002
/** Below this distance a slide goes up and down the picture. Above it, over the ground, as on the map. */
const UPRIGHT = 30
/** Highest spot the camera looks at, in world units. */
const CEILING = 40
/** Least room between the camera and the ground. */
const OFF_GROUND = 0.15
/**
 * How far from what it looks at the camera starts to keep out of houses, and from where on it always does. Nearer by, it
 * is right up to a wall or a roof on purpose. How far in under a roof counts as in the house, and the steepest it rises.
 */
const HOUSES = { from: 3, to: 7, ledge: -0.3, steepest: 80 }
/** After this long without a zoom, or once the pointer is this far off, the next one looks anew for what it is over. */
const REST = 300
const STRAY = 12
/** How quickly the camera follows the hand, and how it sets off on a flight of its own. */
const GRIP = 14
const DEPARTURE = 2.5
/** How far a held key slides the view in a second, in heights of the picture. */
const KEY_SPEED = 0.7

const { clamp, degToRad, lerp, radToDeg, smoothstep } = THREE.MathUtils

/** What is in the middle of the frame, and where the camera is from there. */
type Spot = { focus: THREE.Vector3; azimuth: number; pitch: number; distance: number }

const copyOf = (spot: Spot): Spot => ({ ...spot, focus: spot.focus.clone() })

type Trip = {
  /** Where the camera was when photo mode opened. */
  start: Pose & { zoneStrength: number; lensBlur: number; near: number }
  wanted: Spot
  now: Spot
  lens: Lens
  /** The lens for afar. The nearer the camera, the more it turns into the one near the ground. */
  base: Lens
  /** Where the view was before the close-up. */
  before: { spot: Spot; base: Lens } | null
  closeUp: Chibi | null
  /** The chibi that must not be hidden by a house, until the hand takes over. */
  guide: Chibi | null
  /** The degrees the camera rises for that, or to keep out of a house itself. */
  rise: number
  /** Seconds since the camera set off by itself. */
  flight: number
  touched: boolean
}

type PhotoCameraProps = {
  view: View
  /** Whether it looks at the flat map, which only slides and zooms. */
  flat: boolean
  still: boolean
}

/**
 * The camera of photo mode, on the map and while exploring alike. It is free: a drag turns it round what is in the
 * middle of the frame, a drag with the other button or two fingers slides it, and a zoom closes in on whatever is under
 * the pointer, however small. CameraRig takes over again afterwards.
 */
export function PhotoCamera({ view, flat, still }: PhotoCameraProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const canvas = useThree((state) => state.gl.domElement)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const closeUp = useCloseUp()
  const trip = useRef<Trip | null>(null)
  const keys = useRef(new Set<string>())
  /** What a zoom closes in on: the pointer it was found for, and the zoom that waits until it is. */
  const zoom = useRef({ x: 0, y: 0, last: -Infinity, by: 1, anchor: null as THREE.Vector3 | null, asked: false })

  /** From what is in the middle of the frame to what is in the middle of the canvas. The frame lies beside the settings. */
  const aside = ({ azimuth, pitch, distance }: Spot) => {
    const { x, y, width, height } = view.photo?.frame ?? { x: 0, y: 0, width: size.width, height: size.height }
    const each = spanOf(distance, camera.fov) / size.height
    const el = degToRad(pitch)
    const up = cameraRight(azimuth + 90).multiplyScalar(Math.sin(el)).setY(Math.cos(el))
    return cameraRight(azimuth)
      .multiplyScalar(-(x + width / 2 - size.width / 2) * each)
      .addScaledVector(up, (y + height / 2 - size.height / 2) * each)
  }
  const cameraAt = (spot: Spot) => spot.focus.clone().add(aside(spot)).addScaledVector(towardsCamera(spot.azimuth, spot.pitch), spot.distance)

  /** Takes the middle of the frame to the depth of a point, without changing the picture. The view then turns about it. */
  const refocus = (spot: Spot, point: THREE.Vector3) => {
    const back = towardsCamera(spot.azimuth, spot.pitch)
    const from = cameraAt(spot)
    spot.distance = clamp(from.clone().sub(point).dot(back), NEAREST.model, FARTHEST)
    spot.focus.copy(from).addScaledVector(back, -spot.distance).sub(aside(spot))
  }

  const keepIn = ({ focus }: Spot) => {
    focus.x = clamp(focus.x, -WORLD_W / 2, WORLD_W / 2)
    focus.y = clamp(focus.y, 0, CEILING)
    focus.z = clamp(focus.z, -WORLD_D / 2, WORLD_D / 2)
  }

  /** The hand takes over from a flight, as the camera is now. */
  const grab = () => {
    const now = trip.current
    if (!now) return null
    if (now.guide) {
      now.wanted.pitch = clamp(now.wanted.pitch + now.rise, ...PITCH)
      now.guide = null
      now.rise = 0
    }
    now.flight = Infinity
    now.touched = true
    invalidate()
    return now
  }

  const turnBy = (dx: number, dy: number) => {
    const now = grab()
    if (!now || flat) return
    now.wanted.azimuth -= dx * DRAG.turn
    now.wanted.pitch = clamp(now.wanted.pitch + dy * DRAG.pitch, lowest(now.wanted), PITCH[1])
  }

  /** Slides the view along with the hand, by so many pixels. */
  const slideBy = (dx: number, dy: number) => {
    const { wanted } = grab() ?? {}
    if (!wanted) return
    const each = spanOf(wanted.distance, camera.fov) / size.height
    const el = degToRad(wanted.pitch)
    const ahead = cameraRight(wanted.azimuth + 90)
    const up = flat || wanted.distance > UPRIGHT ? ahead : ahead.multiplyScalar(Math.sin(el)).setY(Math.cos(el))
    wanted.focus.addScaledVector(cameraRight(wanted.azimuth), -dx * each).addScaledVector(up, dy * each)
    keepIn(wanted)
  }

  /** The least pitch at which the camera is still above the ground. */
  const lowest = (spot: Spot) => {
    const level = spot.focus.y + aside(spot).y
    return Math.max(PITCH[0], radToDeg(Math.asin(clamp((OFF_GROUND - level) / spot.distance, -1, 1))))
  }

  /** Degrees the camera has to rise so as not to end up in a house. */
  const outOfHouse = (spot: Spot) => {
    const share = smoothstep(spot.distance, HOUSES.from, HOUSES.to)
    if (share === 0) return 0
    for (let pitch = spot.pitch; pitch < HOUSES.steepest; pitch += 1.5) {
      const { x, y, z } = cameraAt({ ...spot, pitch })
      if (y > wallTop(x, z, HOUSES.ledge)) return (pitch - spot.pitch) * share
    }
    return Math.max(0, HOUSES.steepest - spot.pitch) * share
  }

  /** Whether a house stands between the camera and a point in the open. */
  const isBehindHouse = (spot: Spot, { x, y, z }: THREE.Vector3) => {
    const from = cameraAt(spot)
    const away = Math.hypot(from.x - x, from.y - y, from.z - z)
    // Not right by the point, which may be under the eaves.
    for (let gone = 1; gone < away; gone += 0.5) {
      const share = gone / away
      if (wallTop(lerp(x, from.x, share), lerp(z, from.z, share), HOUSES.ledge) > lerp(y, from.y, share)) return true
    }
    return false
  }

  /** Everything draws in towards what is under the pointer, or away from it, so that it stays there. */
  const zoomTo = (now: Trip, anchor: THREE.Vector3, by: number) => {
    const { wanted } = now
    const away = cameraAt(wanted).distanceTo(anchor)
    const least = flat ? NEAREST.flat : NEAREST.model
    const share = Math.min(Math.max(by, Math.min(1, least / Math.min(away, wanted.distance))), Math.max(1, FARTHEST / wanted.distance))
    wanted.focus.sub(anchor).multiplyScalar(share).add(anchor)
    wanted.distance *= share
    keepIn(wanted)
    // Backing off, it goes over a house rather than behind it. It can be taken down again by hand.
    if (share <= 1 || flat || wallTop(anchor.x, anchor.z, HOUSES.ledge) > 0) return
    const { pitch } = wanted
    while (wanted.pitch < HOUSES.steepest && isBehindHouse(wanted, anchor)) wanted.pitch += 1.5
    if (wanted.pitch >= HOUSES.steepest) wanted.pitch = pitch
  }

  /** Goes so many times further off, or nearer, at a spot on the canvas. */
  const zoomBy = (by: number, x: number, y: number) => {
    if (!grab()) return
    const asked = zoom.current
    const time = performance.now()
    if (time - asked.last > REST || Math.hypot(x - asked.x, y - asked.y) > STRAY) {
      Object.assign(asked, { x, y, anchor: null, asked: false })
    }
    asked.last = time
    asked.by *= by
  }

  /** Does the zoom that was asked for, once it is known what there is under the pointer. */
  const settleZoom = (now: Trip) => {
    const asked = zoom.current
    if (asked.by === 1) return
    invalidate()
    if (!asked.anchor && !asked.asked && view.photo && !view.photo.aim) {
      asked.asked = true
      view.photo.aim = {
        at: new THREE.Vector2(asked.x, asked.y),
        found: (point) => {
          if (!asked.asked) return
          const inSight = Math.abs(point.x) < WORLD_W && Math.abs(point.z) < WORLD_D && Math.abs(point.y) < CEILING
          if (inSight && !flat) {
            refocus(now.now, point)
            refocus(now.wanted, point)
          }
          // Over the sky, or the flat map's sheet, it is the middle of the frame.
          asked.anchor = inSight ? point.clone() : now.wanted.focus.clone()
          invalidate()
        },
      }
    }
    if (!asked.anchor) return
    zoomTo(now, asked.anchor, asked.by)
    asked.by = 1
  }

  // What the listeners below call, so that they need not start anew each time.
  const hands = useRef({ turnBy, slideBy, zoomBy })
  useEffect(() => {
    hands.current = { turnBy, slideBy, zoomBy }
  })

  useEffect(() => {
    const fingers = new Map<number, { x: number; y: number; sliding: boolean }>()
    let gone = 0
    const middle = () => {
      const all = [...fingers.values()]
      const spread = all.length > 1 ? Math.hypot(all[1].x - all[0].x, all[1].y - all[0].y) : 0
      return { x: all.reduce((sum, { x }) => sum + x, 0) / all.length, y: all.reduce((sum, { y }) => sum + y, 0) / all.length, spread }
    }
    const onCanvas = (x: number, y: number) => {
      const box = canvas.getBoundingClientRect()
      return [x - box.left, y - box.top] as const
    }
    const press = (event: PointerEvent) => {
      // The right button, or what stands in for it.
      const sliding = event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, sliding })
      gone = 0
    }
    const move = (event: PointerEvent) => {
      // A button let go where no release was heard.
      if (!event.buttons) fingers.delete(event.pointerId)
      const finger = fingers.get(event.pointerId)
      if (!finger) return
      const before = middle()
      finger.x = event.clientX
      finger.y = event.clientY
      const after = middle()
      const [dx, dy] = [after.x - before.x, after.y - before.y]
      // A tap is never quite still, and must not cut a flight short.
      gone += Math.hypot(dx, dy)
      if (gone <= DRAG_LIMIT && fingers.size === 1) return
      view.dragging = true
      if (fingers.size > 1) {
        hands.current.slideBy(dx, dy)
        hands.current.zoomBy(before.spread / Math.max(1, after.spread), ...onCanvas(after.x, after.y))
      } else if (finger.sliding || flat) hands.current.slideBy(dx, dy)
      else hands.current.turnBy(dx, dy)
    }
    const lift = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
      if (fingers.size) return
      view.dragging = false
      invalidate()
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      hands.current.zoomBy(Math.exp(pixelsDown(event) * WHEEL), ...onCanvas(event.clientX, event.clientY))
    }
    // The right button slides the view, so its menu would be in the way.
    const refuse = (event: Event) => event.preventDefault()
    const unwatch = watchTrackpad([canvas], {
      onSlide: (dx, dy, { turning }) => (turning ? hands.current.turnBy(-dx, -dy) : hands.current.slideBy(-dx, -dy)),
      onPinch: (nearer, x, y) => hands.current.zoomBy(1 / nearer, ...onCanvas(x, y)),
      onTwist: (turn) => hands.current.turnBy(-radToDeg(turn) / DRAG.turn, 0),
    })
    canvas.addEventListener('pointerdown', press)
    canvas.addEventListener('wheel', wheel, { passive: false })
    canvas.addEventListener('contextmenu', refuse)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    return () => {
      unwatch()
      view.dragging = false
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('contextmenu', refuse)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
    }
  }, [canvas, flat, invalidate, view])

  useEffect(() => watchMoveKeys(keys.current, invalidate), [invalidate])

  /** Sets off to a chibi, or from there back to where the view was before. */
  const depart = (now: Trip) => {
    if (closeUp) {
      now.before ??= { spot: copyOf(now.wanted), base: now.base }
      const tall = CHIBI_HEIGHT * closeUp.size
      const share = (CLOSE.share * (view.photo?.frame.height ?? size.height)) / size.height
      now.base = flat ? now.base : ROAM_LENS
      now.wanted.focus.set(...closeUp.at)
      // On the flat map it lies with its head to the north.
      if (flat) now.wanted.focus.z -= tall / 2
      else now.wanted.focus.y += tall / 2
      now.wanted.distance = Math.max(flat ? NEAREST.flat : 0, tall / share / spanOf(1, verticalFov(now.base.focalLength, size.width / size.height)))
      if (!flat) now.wanted.pitch = CLOSE.pitch
      now.guide = flat ? null : closeUp
    } else if (now.before) {
      const { spot, base } = now.before
      Object.assign(now, { wanted: { ...spot, azimuth: nearTurn(spot.azimuth, now.now.azimuth) }, base, before: null, guide: null, rise: 0 })
    }
    now.closeUp = closeUp
    now.flight = 0
    now.touched = true
    zoom.current.by = 1
    zoom.current.last = -Infinity
  }

  // After PhotoLens, which measures the frame, and in place of CameraRig.
  useFrame((_, delta) => {
    if (!view.photo) return
    if (!trip.current) {
      const pose = readPose(camera, view.focus, view.lens)
      const spot: Spot = { focus: pose.target.clone(), azimuth: pose.azimuth, pitch: pose.elevation, distance: pose.distance }
      spot.focus.sub(aside(spot))
      const { zoneStrength, lensBlur } = view
      trip.current = {
        start: { ...pose, zoneStrength, lensBlur, near: camera.near },
        wanted: copyOf(spot),
        now: spot,
        lens: pose.lens,
        base: pose.lens,
        before: null,
        closeUp: null,
        guide: null,
        rise: 0,
        flight: Infinity,
        touched: false,
      }
    }
    const own = trip.current
    if (own.closeUp !== closeUp) depart(own)
    settleZoom(own)

    const step = Math.min(delta, 1 / 24)
    const { wanted, now, start } = own
    const [right, ahead] = pushOf(keys.current)
    if (right || ahead) slideBy(-right * step * KEY_SPEED * size.height, ahead * step * KEY_SPEED * size.height)

    own.flight += step
    // Gently at first, when it goes by itself.
    const t = still ? 1 : 1 - Math.exp(-step * lerp(DEPARTURE, GRIP, Math.min(1, own.flight / 2)))
    if (own.guide) {
      const [x, y, z] = own.guide.at
      const off = aside(now)
      const rise = riseOver(x, y + BELOW + CHIBI_HEIGHT * 0.5 * own.guide.size, z, { x: off.x, z: off.z }, now.azimuth, wanted.pitch, now.distance)
      own.rise = still ? rise : THREE.MathUtils.damp(own.rise, rise, 5, step)
      if (Math.abs(rise - own.rise) > 0.02) invalidate()
    } else if (own.touched && !flat) {
      const rise = outOfHouse(wanted)
      own.rise = still ? rise : THREE.MathUtils.damp(own.rise, rise, 5, step)
      if (Math.abs(rise - own.rise) > 0.02) invalidate()
    }
    const goalPitch = wanted.pitch + own.rise
    const unsettled =
      now.focus.distanceTo(wanted.focus) / now.distance +
      Math.abs(now.distance / wanted.distance - 1) +
      Math.abs(now.azimuth - wanted.azimuth) / 60 +
      Math.abs(now.pitch - goalPitch) / 60
    // All by the same share, so that what is under the pointer stays there on the way.
    now.focus.lerp(wanted.focus, t)
    now.distance = lerp(now.distance, wanted.distance, t)
    now.azimuth = lerp(now.azimuth, wanted.azimuth, t)
    now.pitch = lerp(now.pitch, goalPitch, t)
    if (own.touched && !flat) now.pitch = Math.max(now.pitch, lowest(now))
    if (unsettled > 1e-4) invalidate()

    const nearer = own.touched ? 1 - smoothstep(now.distance / start.distance, 0.1, 0.6) : 0
    const near = own.base === ROAM_LENS ? 1 : flat ? 0 : nearer
    own.lens = mixLens(own.lens, { ...mixLens(own.base, ROAM_LENS, near), focalLength: own.base.focalLength }, t)
    view.lens = own.lens
    view.zoneStrength = start.zoneStrength * (1 - near)
    view.lensBlur = lerp(start.lensBlur, ROAM_BLUR, near)
    // The hole in the houses is for the character, seen from behind.
    if (own.touched) clayUniforms.uOpening.value.w = 0

    setFov(camera, verticalFov(own.lens.focalLength * view.zoom, size.width / size.height))
    setNear(camera, clamp(now.distance * 0.08, 0.05, Math.min(NEAR.map, start.near)))
    view.focus.copy(now.focus).add(aside(now))
    camera.position.copy(view.focus).addScaledVector(towardsCamera(now.azimuth, now.pitch), now.distance)
    camera.lookAt(view.focus)
    frameCount.span = spanOf(now.distance, camera.fov)
  })

  return null
}
