import { formatSet, type Session } from '../data'
import { formatMinutes, isLogged, loggedSetCount } from './ops'

/**
 * A finished Session's logged sets per exercise, with Edit this session.
 * Shown after Finish, and reused by History (#20).
 */
export function SessionSummary({
  session,
  onEdit,
  onDone,
}: {
  session: Session
  onEdit: () => void
  onDone?: () => void
}) {
  const date = new Date(session.finishedAt ?? session.startedAt).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const duration = session.finishedAt ? ` · ${formatMinutes(session.finishedAt - session.startedAt)}` : ''
  const count = loggedSetCount(session)
  return (
    <section className="summary" aria-label="Session summary">
      <div>
        <h2 className="summary-title">{session.workoutName}</h2>
        <p className="muted">
          {date}
          {duration} · {count} {count === 1 ? 'set' : 'sets'} logged
        </p>
      </div>
      <ul className="summary-list">
        {session.exercises.map((e, x) => {
          const sets = e.sets.filter(isLogged)
          return (
            <li key={`${e.plannedExerciseId}-${x}`} className="summary-row">
              <span className="summary-name">{e.exerciseName}</span>
              <span className="summary-sets">
                {sets.length ? sets.map(formatSet).join(', ') : e.skipped ? 'Skipped' : '—'}
              </span>
            </li>
          )
        })}
      </ul>
      <div className="summary-actions">
        <button type="button" className="secondary" onClick={onEdit}>
          Edit this session
        </button>
        {onDone && (
          <button type="button" className="primary" onClick={onDone}>
            Done
          </button>
        )}
      </div>
    </section>
  )
}
