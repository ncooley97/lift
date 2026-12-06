import { formatRest, type RestState } from './restTimer'

/** Under the session header: the countdown with a draining line, then a green "Rest over". */
export function RestBar({ state, onOpen }: { state: RestState; onOpen: () => void }) {
  if (state.kind === 'resting') {
    return (
      <button type="button" className="rest-bar" onClick={onOpen} aria-label={`Resting, ${formatRest(state.remainingMs)} left. Adjust or skip`}>
        <b className="rest-bar-time">{formatRest(state.remainingMs)}</b>
        <span className="rest-bar-label">Resting · tap to adjust or skip</span>
        <i className="rest-bar-line" style={{ width: `${state.fraction * 100}%` }} aria-hidden="true" />
      </button>
    )
  }
  if (state.kind === 'over') {
    return (
      <div className="rest-bar over" role="status">
        <b className="rest-bar-time">Rest over</b>
        <span className="rest-bar-label">Time for your next set</span>
      </div>
    )
  }
  return null
}
