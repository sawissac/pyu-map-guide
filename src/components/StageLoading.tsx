import { useState } from 'react'
import boy from '../chibi/peek-boy.webp'
import girl from '../chibi/peek-girl.webp'
import { CAMPUS_NAME } from '../data/campus'
import {
  SKETCH,
  SKETCH_PATHS,
  SKETCH_PAVED,
  SKETCH_PONDS,
  SKETCH_ROADS,
  SKETCH_ROOFS,
  SKETCH_STREAMS,
  SKETCH_TREES,
  SKETCH_WALLS,
  SKETCH_WAVES,
} from '../lib/campusSketch'
import './StageLoading.css'

/** What there is to wait for, one after another: the code of the model, the model itself, and that it runs smoothly. */
const STEPS = ['Unfolding the campus map', 'Putting up the buildings', 'Turning on the lights'] as const

export type LoadingStep = 0 | 1 | 2

/** The sheet folds in three. Each fold shows its own third of one drawing. */
const FOLDS = ['left', 'centre', 'right'] as const
const FOLD_WIDTH = SKETCH.width / FOLDS.length

/** How much wider than what they go round the ink lines are, in reference pixels. */
const INK = 9

/** Round the edge of the sheet. They blow away as it grows into the model. */
const CLOUDS = ['west', 'east', 'south'] as const
const CLOUD = 'M34 92a26 26 0 0 1 2-52a40 40 0 0 1 74-14a32 32 0 0 1 52 20a24 24 0 0 1 4 46z'
const CLOUD_SHADE = 'M34 92a26 26 0 0 1-25-20c18 9 34 4 44-4c14 14 40 12 52 0c16 12 40 8 58-14a24 24 0 0 1 3 38z'

/** They look over the upper edge of the sheet. Both pictures are of the same size, with each of them in place. */
const FRIENDS = { boy, girl }

type StageLoadingProps = {
  step: LoadingStep
  done: boolean
}

/** Comes up from behind the sheet, but not before the picture is there. */
function Friend({ who }: { who: keyof typeof FRIENDS }) {
  const [here, setHere] = useState(false)
  const className = ['stage-loading__friend', `stage-loading__friend--${who}`, here && 'stage-loading__friend--here'].filter(Boolean).join(' ')
  return <img className={className} src={FRIENDS[who]} alt="" width="840" height="434" onLoad={() => setHere(true)} />
}

/** Covers the stage until the model is loaded and runs smoothly, then grows into it. The campus is drawn as it is, in the ink and flat shades of an anime map. */
export function StageLoading({ step, done }: StageLoadingProps) {
  const className = ['stage-loading', step > 0 && 'stage-loading--building', done && 'stage-loading--done'].filter(Boolean).join(' ')
  return (
    <div className={className} data-testid="stage-loading-content">
      <div className="stage-loading__middle">
        <div className="stage-loading__map" aria-hidden="true">
          {FOLDS.map((fold, i) => {
            const viewBox = `${SKETCH.x + i * FOLD_WIDTH} ${SKETCH.y} ${FOLD_WIDTH} ${SKETCH.height}`
            return (
              <span key={fold} className={`stage-loading__fold stage-loading__fold--${fold}`}>
                <svg className="stage-loading__drawing" viewBox={viewBox}>
                  <clipPath id={`stage-loading-shore-${fold}`}>
                    <path d={SKETCH_PONDS} />
                  </clipPath>
                  <path className="stage-loading__shadow" d={SKETCH_TREES.shadows} />
                  <path className="stage-loading__paved" d={SKETCH_PAVED} />
                  {SKETCH_STREAMS.map(([width, d]) => (
                    <path key={width} className="stage-loading__ink" d={d} strokeWidth={Number(width) + INK} />
                  ))}
                  <path className="stage-loading__ink" d={SKETCH_PONDS} strokeWidth={INK} />
                  {SKETCH_STREAMS.map(([width, d]) => (
                    <path key={width} className="stage-loading__stream" d={d} strokeWidth={width} />
                  ))}
                  <path className="stage-loading__pond" d={SKETCH_PONDS} />
                  <path className="stage-loading__foam" d={SKETCH_PONDS} clipPath={`url(#stage-loading-shore-${fold})`} />
                  <path className="stage-loading__wave" d={SKETCH_WAVES} />
                  {SKETCH_PATHS.map(([width, d]) => (
                    <path key={width} className="stage-loading__path" d={d} strokeWidth={width} />
                  ))}
                  {SKETCH_ROADS.map(([width, d]) => (
                    <path key={width} className="stage-loading__ink" d={d} strokeWidth={Number(width) + INK} />
                  ))}
                  {SKETCH_ROADS.map(([width, d]) => (
                    <path key={width} className="stage-loading__road" d={d} strokeWidth={width} />
                  ))}
                  {SKETCH_TREES.crowns.map(({ kind, whole, lit }) => (
                    <g key={kind} className={`stage-loading__crown stage-loading__crown--${kind}`}>
                      <path className="stage-loading__ink" d={whole} strokeWidth={INK} />
                      <path className="stage-loading__leaves" d={whole} />
                      <path className="stage-loading__sunlit" d={lit} />
                    </g>
                  ))}
                </svg>
                <svg className="stage-loading__drawing stage-loading__drawing--roofs" viewBox={viewBox}>
                  <path className="stage-loading__wall" d={SKETCH_WALLS} transform="translate(0 13)" />
                  {SKETCH_ROOFS.map(([colour, d]) => (
                    <path key={colour} className="stage-loading__roof" d={d} style={colour ? { fill: colour } : undefined} />
                  ))}
                </svg>
              </span>
            )
          })}
          <span className="stage-loading__friends">
            <Friend who="boy" />
            <Friend who="girl" />
          </span>
          {CLOUDS.map((side) => (
            <svg key={side} className={`stage-loading__cloud stage-loading__cloud--${side}`} viewBox="0 0 200 100">
              <path className="stage-loading__puff" d={CLOUD} />
              <path className="stage-loading__puff-shade" d={CLOUD_SHADE} />
              <path className="stage-loading__puff-line" d={CLOUD} />
            </svg>
          ))}
        </div>
        <div className="stage-loading__words">
          <p className="stage-loading__name">{CAMPUS_NAME.name}</p>
          <p className="stage-loading__text" role="status" data-testid="stage-loading-message">
            <span key={step} className="stage-loading__line">
              {STEPS[step]}
            </span>
          </p>
          <span className="stage-loading__steps" aria-hidden="true">
            {STEPS.map((text, i) => (
              <span
                key={text}
                className={['stage-loading__step', (i < step || done) && 'stage-loading__step--done', i === step && !done && 'stage-loading__step--current']
                  .filter(Boolean)
                  .join(' ')}
              />
            ))}
          </span>
        </div>
      </div>
    </div>
  )
}
