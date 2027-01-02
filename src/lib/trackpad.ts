/** What a swipe or pinch on a trackpad asks of a map. */
type Trackpad = {
  /** Two fingers slid, in CSS pixels, signed as a page would scroll. `turning` while Shift is held. */
  onSlide: (dx: number, dy: number, now: { fresh: boolean; turning: boolean }) => void
  /** Two fingers went apart or together: how many times nearer, and where in the window. */
  onPinch: (nearer: number, x: number, y: number, now: { fresh: boolean }) => void
  /** A mouse wheel turned by a notch: how far down, in CSS pixels, and where in the window. Answers whether that did anything. */
  onNotch?: (down: number, x: number, y: number) => boolean
  /** Two fingers twisted, clockwise, in radians. Only Safari tells. */
  onTwist?: (turn: number, now: { fresh: boolean }) => void
}

/** Safari has its own events for a pinch, which TypeScript does not know. */
type GestureEvent = UIEvent & { scale: number; rotation: number; clientX: number; clientY: number }

/** Without a wheel event for this long, the next one starts a new swipe, in milliseconds. */
const PAUSE = 200
const PAUSE_STEPS = 4
/** How much nearer a pinch goes for each pixel it reports. Browsers send a hundred times the logarithm of the spread. */
const PINCH = 0.01
/** The most pixels one event of a pinch counts for. A mouse wheel turned with Ctrl held reports far more at once. */
const PINCH_MOST = 30
/** The same as PINCH, for a swipe with Cmd held, and for a wheel that scrolls smoothly. */
const CMD_ZOOM = 0.004
const WHEEL_ZOOM = 0.002
/** How far two fingers must twist before the map turns with them, in radians. A pinch is never quite straight. */
export const TWIST_START = 0.1

const APPLE = /Mac|iPad|iPhone/.test(navigator.platform)

/** Pixels in a line. Firefox counts a mouse wheel in lines, three to a notch, where others say 100 pixels. */
const LINE = 33

/** How far a wheel event goes down the page, in CSS pixels whatever the browser counts in. */
export const pixelsDown = (event: WheelEvent) => event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : LINE)

/** Whether a wheel event is from a mouse that turns notch by notch, or null where it could be either. */
function isNotched(event: WheelEvent) {
  // Read before the distances, or Firefox reports a mouse in pixels too.
  if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return true
  if (event.deltaX && event.deltaY) return false
  const size = Math.abs(event.deltaY || event.deltaX)
  if (APPLE) {
    // A mouse goes by tenths of a line of 40 pixels, rounded so that they come out as 4.000244. All else sends whole pixels.
    if (!Number.isInteger(size)) return Math.abs(size / 4 - Math.round(size / 4)) < 1e-3 || null
    return size % 40 === 0 || (size % 20 === 0 ? null : false)
  }
  // Elsewhere each notch of a wheel is 120 of the old unit.
  const { wheelDeltaX = 0, wheelDeltaY = 0 } = event as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number }
  const old = wheelDeltaY || wheelDeltaX
  return (old && old % 120 === 0) || null
}

/** Whether a wheel event can only be from a mouse: a Mac sends whole pixels for anything else. */
const isSurelyNotched = (event: WheelEvent) =>
  event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL || (APPLE && !Number.isInteger(event.deltaY) && isNotched(event) === true)

/**
 * Some mice scroll as smoothly as a trackpad, or a tool such as Mac Mouse Fix or Logi Options+ makes them, and no
 * event tells the two apart. Fingers hardly ever go dead straight, though, and a wheel always does. Nor can they move
 * the pointer while they scroll, as a hand on a mouse does. So the last device found out is taken to be the one in use,
 * here and on the next visit.
 */
const STORE_KEY = 'pyu-scroll-device'
/** Pixels from which an event says how straight a scroll goes. In a slower one, going a little across is rounded away. */
const TELLING = 4
/** Such events in a row, all dead straight, that give away a wheel, and moves of the pointer during a scroll that do. */
const STRAIGHT_MOST = 5
const MOVES_MOST = 3
/** Most time between a move of the pointer and the scrolling before and after it, for them to be at once, in milliseconds. */
const AT_ONCE = 40
type Device = 'wheel' | 'trackpad'
let known: Device = 'wheel'
try {
  if (localStorage.getItem(STORE_KEY) === 'trackpad') known = 'trackpad'
} catch {
  // Without storage it is found out anew each time.
}
let straight = 0
const learn = (device: Device) => {
  straight = 0
  if (known === device) return
  known = device
  try {
    localStorage.setItem(STORE_KEY, device)
  } catch {
    // It still counts until the page is left.
  }
}

/**
 * Listens for a trackpad over `nodes`. The notches of a mouse wheel that `onNotch` has no use for pass by untouched, for
 * whoever else listens there.
 * A wheel that scrolls smoothly counts as a pinch, since it sends far too many events to take each for a notch.
 * `fresh` marks the start of a swipe. The rest includes its run-out, which a Mac sends on after the fingers have left.
 */
export function watchTrackpad(nodes: Element[], { onSlide, onPinch, onNotch, onTwist }: Trackpad) {
  const watch = new AbortController()
  const { signal } = watch
  /** The scroll under way: whether it goes by notches, how many events it has had, and which ways it went. */
  let scroll = { notched: false, across: false, down: false, moves: 0 }
  /** How far the map has slid in this scroll, to be taken back if it turns out to be a wheel's. */
  let slid = 0
  let lastWheel = -Infinity
  let lastMove = -Infinity
  let fresh = true
  let pause = 0
  /** The pinch that Safari reports now, as it was last heard. */
  let gesture: { scale: number; rotation: number; turning: boolean } | null = null
  const fingers = new Set<number>()

  /**
   * Waits out the pause in short steps. A page too busy to hear a swipe for a while holds up only one of them, so it
   * does not take the rest of that swipe for a new one.
   */
  const rest = (steps: number) => {
    pause = window.setTimeout(() => {
      if (steps > 1) return rest(steps - 1)
      fresh = true
    }, PAUSE / PAUSE_STEPS)
  }

  const take = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  const wheel = (event: WheelEvent) => {
    const notched = isNotched(event)
    const starts = fresh
    fresh = false
    if (starts) {
      scroll = { notched: notched === true, across: false, down: false, moves: 0 }
      slid = 0
    }
    const movedMeanwhile = lastMove - lastWheel < AT_ONCE && event.timeStamp - lastMove < AT_ONCE && lastMove > lastWheel
    lastWheel = event.timeStamp
    window.clearTimeout(pause)
    rest(PAUSE_STEPS)
    if (gesture) return take(event)
    // Browsers report a pinch as a wheel turned with Ctrl held.
    if (event.ctrlKey) {
      take(event)
      return onPinch(Math.exp(-Math.min(PINCH_MOST, Math.max(-PINCH_MOST, pixelsDown(event))) * PINCH), event.clientX, event.clientY, { fresh: starts })
    }
    // Fast swipes now and then look like a notch for an event, so only the start of one can make it a mouse.
    if (notched === false) scroll.notched = false
    if (isSurelyNotched(event)) {
      scroll.notched = true
      learn('wheel')
    }
    if (scroll.notched) {
      if (onNotch?.(pixelsDown(event), event.clientX, event.clientY)) take(event)
      return
    }
    take(event)
    scroll.across ||= event.deltaX !== 0
    scroll.down ||= event.deltaY !== 0
    // Only across may be the second wheel that some mice have.
    if (scroll.across && scroll.down) learn('trackpad')
    if (scroll.across) straight = 0
    else if (known === 'trackpad' && !event.shiftKey) {
      if (movedMeanwhile) scroll.moves += 1
      if (Math.abs(event.deltaY) >= TELLING) straight += 1
      if (straight >= STRAIGHT_MOST || scroll.moves >= MOVES_MOST) {
        learn('wheel')
        // Until now it was taken for a swipe.
        if (slid) onSlide(0, -slid, { fresh: false, turning: false })
      }
    }
    const zoom = event.metaKey ? CMD_ZOOM : known === 'wheel' && !scroll.across && !event.shiftKey ? WHEEL_ZOOM : 0
    if (zoom) onPinch(Math.exp(-event.deltaY * zoom), event.clientX, event.clientY, { fresh: starts })
    else {
      if (!event.shiftKey) slid += event.deltaY
      onSlide(event.deltaX, event.deltaY, { fresh: starts, turning: event.shiftKey })
    }
  }

  const begin = (event: Event) => {
    // Fingers on a touch screen send these too, and the map follows them already.
    if (fingers.size > 0) return
    take(event)
    gesture = { scale: 1, rotation: 0, turning: false }
  }
  const change = (event: Event) => {
    if (!gesture) return
    take(event)
    const { scale, rotation, clientX, clientY } = event as GestureEvent
    const starts = gesture.scale === 1 && gesture.rotation === 0
    if (scale > 0) onPinch(scale / gesture.scale, clientX, clientY, { fresh: starts })
    if (scale > 0) gesture.scale = scale
    const turn = ((rotation - gesture.rotation) * Math.PI) / 180
    if (gesture.turning) onTwist?.(turn, { fresh: false })
    else gesture.turning = Math.abs(turn) >= TWIST_START
    // Until it turns, the twist adds up from where it began.
    if (gesture.turning) gesture.rotation = rotation
  }
  const end = (event: Event) => {
    if (!gesture) return
    take(event)
    gesture = null
  }

  for (const node of nodes) {
    const options = { capture: true, passive: false, signal }
    node.addEventListener('wheel', (event) => wheel(event as WheelEvent), options)
    node.addEventListener('gesturestart', begin, options)
    node.addEventListener('gesturechange', change, options)
    node.addEventListener('gestureend', end, options)
  }
  const options = { capture: true, signal }
  // The browser also sends moves for a pointer that stays put, when what is under it changes.
  let spot = [0, 0]
  const moved = ({ pointerType, screenX, screenY, timeStamp }: PointerEvent) => {
    if (pointerType !== 'mouse' || (screenX === spot[0] && screenY === spot[1])) return
    spot = [screenX, screenY]
    lastMove = timeStamp
  }
  window.addEventListener('pointermove', moved, options)
  window.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && fingers.add(event.pointerId), options)
  window.addEventListener('pointerup', (event) => fingers.delete(event.pointerId), options)
  window.addEventListener('pointercancel', (event) => fingers.delete(event.pointerId), options)
  return () => {
    window.clearTimeout(pause)
    watch.abort()
  }
}
