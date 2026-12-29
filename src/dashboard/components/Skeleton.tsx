import type { CSSProperties } from 'react'
import './Skeleton.css'

/** Buildings of the drawn stand-in: left, top, width and height. */
const BLOCKS = [
  [90, 96, 150, 84],
  [300, 70, 96, 110],
  [610, 90, 190, 76],
  [120, 300, 110, 120],
  [330, 320, 170, 72],
  [640, 290, 104, 128],
  [820, 330, 120, 74],
  [80, 540, 176, 76],
  [380, 520, 104, 110],
  [600, 550, 200, 70],
]
const PINS = [
  [165, 128],
  [705, 118],
  [415, 346],
  [692, 344],
  [168, 568],
  [432, 575],
]
/** From the first pin to the last, along the roads. */
const ROUTE = 'M165 128 V236 H545 V474 H432 V575'

const turn = (i: number) => ({ '--turn': i }) as CSSProperties

/** Stands in for the map while it loads: a campus of grey blocks, over which light drifts and a route draws itself. */
export function SkeletonMap() {
  return (
    <div className="skeleton__map" aria-hidden="true">
      <svg className="skeleton__drawing" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice">
        <path className="skeleton__road" d="M-300 236 H1300 M-300 474 H1300 M545 -200 V900 M270 236 V900 M860 -200 V474" />
        <path className="skeleton__pond" d="M905 120 q70 -40 130 10 t60 120 q-60 50 -140 10 t-50 -140Z" />
        {BLOCKS.map(([x, y, width, height], i) => (
          <rect key={`${x} ${y}`} className="skeleton__block" style={turn(i)} x={x} y={y} width={width} height={height} rx={10} />
        ))}
        <path className="skeleton__route" d={ROUTE} pathLength={1} />
        {PINS.map(([cx, cy], i) => (
          <circle key={`${cx} ${cy}`} className="skeleton__pin" style={turn(i)} cx={cx} cy={cy} r={17} />
        ))}
      </svg>
      <div className="skeleton__light" />
    </div>
  )
}

/** Stands in for the tabs of the left bar. */
export function SkeletonTabs() {
  return (
    <div className="skeleton__tabs" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="skeleton__tab" style={turn(i)}>
          <span className="skeleton__bone skeleton__bone--icon" />
          <span className="skeleton__bone skeleton__bone--word" />
        </div>
      ))}
    </div>
  )
}

/** Stands in for the panel: its name, a field, and a list. */
export function SkeletonPanel() {
  return (
    <div className="skeleton__panel">
      <p className="skeleton__text" role="status">
        Loading the campus
      </p>
      <span className="skeleton__bone skeleton__bone--title" />
      <span className="skeleton__bone skeleton__bone--field" />
      {[62, 84, 70, 78, 56, 74, 66, 80].map((width, i) => (
        <div key={width} className="skeleton__row" style={{ ...turn(i), '--width': `${width}%` } as CSSProperties}>
          <span className="skeleton__bone skeleton__bone--badge" />
          <span className="skeleton__lines">
            <span className="skeleton__bone skeleton__bone--name" />
            <span className="skeleton__bone skeleton__bone--note" />
          </span>
        </div>
      ))}
    </div>
  )
}
