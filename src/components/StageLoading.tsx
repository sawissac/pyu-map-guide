import './StageLoading.css'

/** Covers the stage until the model is drawn, then lifts. */
export function StageLoading({ done }: { done: boolean }) {
  return (
    <div
      className={done ? 'stage-loading stage-loading--done' : 'stage-loading'}
      role="status"
      data-testid="stage-loading-message"
    >
      <div className="stage-loading__middle">
        <div className="stage-loading__map" aria-hidden="true">
          <span className="stage-loading__fold stage-loading__fold--left" />
          <span className="stage-loading__fold stage-loading__fold--centre" />
          <span className="stage-loading__fold stage-loading__fold--right" />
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
