import './StageLoading.css'

/** The sheet folds in three. Each fold shows its own third of one drawing. */
const FOLDS = ['left', 'centre', 'right'] as const

/** Covers the stage until the model is loaded and runs smoothly, then lifts. */
export function StageLoading({ done }: { done: boolean }) {
  return (
    <div
      className={done ? 'stage-loading stage-loading--done' : 'stage-loading'}
      role="status"
      data-testid="stage-loading-message"
    >
      <div className="stage-loading__middle">
        <div className="stage-loading__map" aria-hidden="true">
          {FOLDS.map((fold, i) => (
            <span key={fold} className={`stage-loading__fold stage-loading__fold--${fold}`}>
              <svg className="stage-loading__drawing" viewBox={`${i * 44} 0 44 96`}>
                <ellipse className="stage-loading__lake" cx="66" cy="32" rx="46" ry="34" />
                <circle className="stage-loading__road" cx="16" cy="104" r="57" />
              </svg>
            </span>
          ))}
          <span className="stage-loading__drop" />
          <span className="stage-loading__pin">
            <svg className="stage-loading__pin-shape" viewBox="0 0 24 30">
              <path className="stage-loading__pin-body" d="M12 1a10.5 10.5 0 0 1 10.5 10.5c0 7-7.2 12.6-10.5 17.5c-3.3-4.900-10.5-10.5-10.5-17.5a10.5 10.5 0 0 1 10.5-10.5z" />
              <circle className="stage-loading__pin-eye" cx="12" cy="11.5" r="4" />
            </svg>
          </span>
        </div>
        <p className="stage-loading__text">Unfolding the campus map</p>
      </div>
    </div>
  )
}
