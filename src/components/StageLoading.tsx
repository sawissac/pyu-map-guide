import { CAMPUS_NAME } from '../data/campus'
import { SKETCH, SKETCH_PATHS, SKETCH_PAVED, SKETCH_PONDS, SKETCH_ROADS, SKETCH_ROOFS, SKETCH_STREAMS } from '../lib/campusSketch'
import './StageLoading.css'

/** What there is to wait for, one after another: the code of the model, the model itself, and that it runs smoothly. */
const STEPS = ['Unfolding the campus map', 'Putting up the buildings', 'Turning on the lights'] as const

export type LoadingStep = 0 | 1 | 2

/** The sheet folds in three. Each fold shows its own third of one drawing. */
const FOLDS = ['left', 'centre', 'right'] as const
const FOLD_WIDTH = SKETCH.width / FOLDS.length

type StageLoadingProps = {
  step: LoadingStep
  done: boolean
}

/** Covers the stage until the model is loaded and runs smoothly, then grows into it. The campus is drawn as it is. */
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
                  <path className="stage-loading__paved" d={SKETCH_PAVED} />
                  {SKETCH_STREAMS.map(([width, d]) => (
                    <path key={width} className="stage-loading__stream" d={d} strokeWidth={width} />
                  ))}
                  <path className="stage-loading__pond" d={SKETCH_PONDS} />
                  {SKETCH_PATHS.map(([width, d]) => (
                    <path key={width} className="stage-loading__path" d={d} strokeWidth={width} />
                  ))}
                  {SKETCH_ROADS.map(([width, d]) => (
                    <path key={width} className="stage-loading__road" d={d} strokeWidth={width} />
                  ))}
                </svg>
                <svg className="stage-loading__drawing stage-loading__drawing--roofs" viewBox={viewBox}>
                  {SKETCH_ROOFS.map(([colour, d]) => (
                    <path key={colour} className="stage-loading__roof" d={d} style={colour ? { fill: colour } : undefined} />
                  ))}
                </svg>
              </span>
            )
          })}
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
