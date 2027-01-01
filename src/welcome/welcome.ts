/** What moves on the page at /welcome: the scroll, the blue line with who walks it, and the films. */

import Lenis from 'lenis'

const calm = matchMedia('(prefers-reduced-motion: reduce)')

const find = <T extends Element>(selector: string) => document.querySelector<T>(selector)!

const journey = find<HTMLElement>('[data-journey]')
/** The whole way, in dots. All that is asked about the line is asked of this one. */
const line = find<SVGPathElement>('[data-line]')
/** What is walked of it, in several strokes one on the other. */
const walked = find<SVGGElement>('[data-walked]')
const strokes = document.querySelectorAll<SVGPathElement>('[data-stroke]')
const walker = find<HTMLImageElement>('[data-walker]')
const shades = document.querySelectorAll<SVGLinearGradientElement>('[data-shade]')
const sign = find<HTMLElement>('[data-sign]')
const pins = [...document.querySelectorAll<HTMLElement>('[data-pin]')]

type Point = { x: number; y: number }

/** How far down the window the walker is kept, as a share of its height. */
const EYE_LEVEL = 0.62
/** How far the line hangs over the edge of the desk before anybody scrolls. */
const OVERHANG = 40
/** How much of the way that is left is walked in a second. */
const PACE = 5

let length = 0
let gone = 0
let pinLengths: number[] = []

/** A line through the corners, each of them rounded as on the map. */
function rounded(points: readonly Point[], radius: number): string {
  let path = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const [from, at, to] = [points[i - 1], points[i], points[i + 1]]
    const before = Math.hypot(at.x - from.x, at.y - from.y)
    const after = Math.hypot(to.x - at.x, to.y - at.y)
    const r = Math.min(radius, before / 2, after / 2)
    if (r < 1) continue
    const enter = { x: at.x + ((from.x - at.x) / before) * r, y: at.y + ((from.y - at.y) / before) * r }
    const leave = { x: at.x + ((to.x - at.x) / after) * r, y: at.y + ((to.y - at.y) / after) * r }
    path += `L${enter.x} ${enter.y}Q${at.x} ${at.y} ${leave.x} ${leave.y}`
  }
  const end = points[points.length - 1]
  return `${path}L${end.x} ${end.y}`
}

/** The length of the line down to a height. It never climbs, so halving finds it. */
function lengthAt(y: number): number {
  let low = 0
  let high = length
  while (high - low > 0.5) {
    const middle = (low + high) / 2
    if (line.getPointAtLength(middle).y < y) low = middle
    else high = middle
  }
  return high
}

/** Lays the line from the edge of the desk, through the pins, to the night sky. */
function lay() {
  const box = journey.getBoundingClientRect()
  const centre = box.width / 2
  // On a phone the sign at the start is as wide as the page, and the line turns off before it.
  const wide = sign.getBoundingClientRect().right - box.left > centre + 1
  // In none of the pictures is the line quite in the middle. A phone shows other ones, or larger.
  const start = centre + box.width * (wide ? 0.0009 : -0.0009)
  const end = centre - box.width * (wide ? 0.0027 : 0.0015)
  const points: Point[] = [{ x: start, y: 0 }]
  const turn = (x: number, y: number) => points.push({ x: points[points.length - 1].x, y }, { x, y })

  const spots = pins.map((pin) => {
    const spot = pin.getBoundingClientRect()
    const stop = pin.parentElement!.getBoundingClientRect()
    return { x: spot.left + spot.width / 2 - box.left, y: spot.top + spot.height / 2 - box.top, top: stop.top - box.top }
  })
  // The bend into a stop lies in the free space above it.
  spots.forEach((spot, i) => turn(spot.x, i === 0 && wide ? 56 : spot.top + Math.min(44, (spot.y - spot.top) / 2)))
  const last = pins[pins.length - 1].parentElement!.getBoundingClientRect().bottom - box.top
  turn(end, last + 90)
  points.push({ x: end, y: box.height })

  const path = rounded(points, Math.min(64, box.width * 0.05))
  for (const stroke of [line, ...strokes]) stroke.setAttribute('d', path)
  for (const shade of shades) shade.setAttribute('y2', String(box.height))
  length = line.getTotalLength()
  walked.style.strokeDasharray = `${length} ${length}`
  pinLengths = spots.map((spot) => lengthAt(spot.y))
  show()
}

function show() {
  walked.style.strokeDashoffset = String(length - gone)
  // Its width and light change on the way, to be those of either picture when that one is in sight.
  const box = journey.getBoundingClientRect()
  const share = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)))
  walked.style.setProperty('--walked', share.toFixed(4))
  pins.forEach((pin, i) => pin.classList.toggle('stop__pin--reached', gone >= pinLengths[i] - 1))

  const here = line.getPointAtLength(gone)
  const before = line.getPointAtLength(Math.max(0, gone - 4))
  const step = calm.matches ? 0 : Math.sin(gone / 14) * 4
  // The drawing walks to the right. To the left it is turned over.
  const facing = here.x < before.x - 1 ? -1 : 1
  walker.style.transform = `translate(${here.x}px, ${here.y}px) translate(-50%, -88%) rotate(${step}deg) scaleX(${facing})`
  // Gone at both ends, where the pictures have the two of them.
  const out = !calm.matches && gone > OVERHANG * 4 && gone < length - innerHeight * 0.35
  walker.classList.toggle('journey__walker--out', out)
}

let ticking = false
let last = 0

function goal(): number {
  if (calm.matches) return length
  const y = innerHeight * EYE_LEVEL - journey.getBoundingClientRect().top
  return y >= journey.offsetHeight ? length : lengthAt(Math.max(OVERHANG, y))
}

function tick(now: number) {
  const seconds = Math.min(0.05, (now - last) / 1000)
  last = now
  const left = goal() - gone
  gone = Math.abs(left) < 0.5 ? gone + left : gone + left * (1 - Math.exp(-PACE * seconds))
  show()
  ticking = Math.abs(left) >= 0.5
  if (ticking) requestAnimationFrame(tick)
}

function walk() {
  if (ticking) return
  ticking = true
  last = performance.now()
  requestAnimationFrame(tick)
}

// Before anything asks where the walker is: a line without a path has no points.
lay()
// Fonts and pictures change how high the page is, and with it where the pins are.
new ResizeObserver(() => {
  lay()
  walk()
}).observe(journey)
addEventListener('scroll', walk, { passive: true })
calm.addEventListener('change', walk)

/** Lets the page glide after a mouse wheel. Fingers on a screen scroll as they always do. */
let glide: Lenis | undefined
function smooth() {
  glide?.destroy()
  glide = calm.matches ? undefined : new Lenis({ autoRaf: true, lerp: 0.09 })
}
smooth()
calm.addEventListener('change', smooth)

const PAUSE = 'M6 4h4v16H6zM14 4h4v16h-4z'
const PLAY = 'M7 4l13 8-13 8z'

/** A film runs while it is in sight, unless it was paused, or the visitor asked for less motion. */
for (const film of document.querySelectorAll<HTMLVideoElement>('[data-clip]')) {
  let wanted = !calm.matches
  let inSight = false

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'clip__toggle'
  button.innerHTML = '<svg class="clip__icon" viewBox="0 0 24 24" aria-hidden="true"><path /></svg>'
  const icon = button.querySelector('path')!
  film.after(button)

  const update = () => {
    button.setAttribute('aria-label', wanted ? 'Pause the film' : 'Play the film')
    icon.setAttribute('d', wanted ? PAUSE : PLAY)
    // A browser that saves power may refuse to play. The poster stays then.
    if (wanted && inSight) film.play().catch(() => {})
    else film.pause()
  }

  button.addEventListener('click', () => {
    wanted = !wanted
    update()
  })
  new IntersectionObserver(
    ([entry]) => {
      inSight = entry.isIntersecting
      update()
    },
    { threshold: 0.25 },
  ).observe(film)
  update()
}
