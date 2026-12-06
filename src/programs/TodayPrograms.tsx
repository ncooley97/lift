import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getInProgressSession, listProgramOverviews, startSession, useLive } from '../data'
import { nextUpLabel } from './ProgramsScreen'

/**
 * Today tab: each Program with its Next up and a Start button. While a
 * Session is in progress the Resume card (TodaySession) takes over, so the
 * Start buttons are hidden.
 */
export function TodayPrograms() {
  const overviews = useLive(listProgramOverviews)
  const running = useLive(async () => (await getInProgressSession()) ?? null)
  const [starting, setStarting] = useState(false)
  const navigate = useNavigate()

  if (!overviews || running === undefined) return null
  if (!overviews.length) {
    return (
      <p className="empty">
        Make a program and its Next up workout shows here. <Link to="/programs">Go to Programs</Link>
      </p>
    )
  }

  const start = async (workoutId: string, programId: string) => {
    if (starting) return
    setStarting(true)
    try {
      const session = await startSession(workoutId, programId)
      navigate(`/session/${session.id}`)
    } finally {
      setStarting(false)
    }
  }

  return (
    <ul className="cards" aria-label="Programs">
      {overviews.map((o) => {
        const { program, nextUp } = o
        return (
        <li key={program.id} className="card today-program">
          <div className="today-program-text">
            <p className="card-title">{program.name}</p>
            <p className="card-sub">{nextUpLabel(o)}</p>
          </div>
          {nextUp && !running && (
            <button
              type="button"
              className="primary"
              aria-label={`Start ${nextUp.name}`}
              disabled={starting}
              onClick={() => void start(nextUp.id, program.id)}
            >
              Start
            </button>
          )}
        </li>
        )
      })}
    </ul>
  )
}
