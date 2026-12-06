import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Sheet } from '../components/Sheet'
import { getInProgressSession, listWorkoutsByName, startSession, useLive } from '../data'
import { formatMinutes } from './ops'
import { useNow } from './useNow'

/**
 * Today tab. `resume` (above the programs): the Resume card while a Session is
 * in progress. `start` (below them): Start another workout, a sheet listing
 * every Workout, when nothing is in progress.
 */
export function TodaySession({ part }: { part: 'resume' | 'start' }) {
  const navigate = useNavigate()
  const running = useLive(async () => (await getInProgressSession()) ?? null)
  const workouts = useLive(listWorkoutsByName)
  const [picking, setPicking] = useState(false)
  const now = useNow(30_000, !!running)

  if (running === undefined) return null

  if (running) {
    if (part !== 'resume') return null
    return (
      <ul className="cards today-session">
        <li>
          <Link to={`/session/${running.id}`} className="card resume-card">
            <p className="card-title">Resume {running.workoutName}</p>
            <p className="card-sub">In progress · {formatMinutes(now - running.startedAt)}</p>
          </Link>
        </li>
      </ul>
    )
  }

  if (part !== 'start') return null

  const start = async (workoutId: string) => {
    const session = await startSession(workoutId)
    navigate(`/session/${session.id}`)
  }

  return (
    <>
      <div className="page-actions today-start">
        <button type="button" className="secondary" onClick={() => setPicking(true)}>
          Start another workout
        </button>
      </div>
      {picking && (
        <Sheet title="Start a workout" onClose={() => setPicking(false)} tall>
          {workouts && !workouts.length && <p className="sheet-message">No workouts yet. Build one in the Workouts tab.</p>}
          <ul className="list picker-list" aria-label="Workouts">
            {workouts?.map((w) => (
              <li key={w.id}>
                <button type="button" className="row" onClick={() => start(w.id)}>
                  <div className="row-title">{w.name}</div>
                  <div className="row-sub">
                    {w.plannedExercises.length} {w.plannedExercises.length === 1 ? 'exercise' : 'exercises'}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  )
}
