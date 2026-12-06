import { Link } from 'react-router'
import { Header } from '../screens/Header'
import { listFinishedSessions, useLive } from '../data'
import { loggedSetCount } from '../session/ops'
import { formatHistoryDate, setsLogged } from './format'

/** History tab: finished Sessions, newest first. Tap one for its summary. */
export function HistoryScreen() {
  const sessions = useLive(listFinishedSessions)

  return (
    <>
      <Header title="History" />
      {sessions && !sessions.length && (
        <p className="empty">Finished sessions show here, newest first. Start one from Today.</p>
      )}
      <ul className="list" aria-label="Sessions">
        {sessions?.map((s) => (
          <li key={s.id}>
            <Link to={`/history/${s.id}`} className="row history-row">
              <div className="row-title">{s.workoutName}</div>
              <div className="row-sub">
                {formatHistoryDate(s.finishedAt ?? s.startedAt)} · {setsLogged(loggedSetCount(s))}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
