import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Header } from '../screens/Header'
import { createProgram, listProgramOverviews, useLive, type ProgramOverview } from '../data'
import { NameSheet } from './NameSheet'

/** The rotation as chips, Next up outlined in green. */
export function RotationChips({ overview }: { overview: ProgramOverview }) {
  if (!overview.workouts.length) return null
  return (
    <ul className="chips rotation" aria-label={`${overview.program.name} rotation`}>
      {overview.workouts.map((w) => {
        const next = w.id === overview.nextUp?.id
        return (
          <li key={w.id} className={next ? 'chip next' : 'chip'} aria-current={next ? 'step' : undefined}>
            {w.name}
          </li>
        )
      })}
    </ul>
  )
}

export function nextUpLabel(overview: ProgramOverview): string {
  return overview.nextUp ? `Next up: ${overview.nextUp.name}` : 'No workouts yet'
}

/** Programs tab: each Program with its Next up and rotation. */
export function ProgramsScreen() {
  const overviews = useLive(listProgramOverviews)
  const [naming, setNaming] = useState(false)
  const navigate = useNavigate()

  return (
    <>
      <Header title="Programs" />
      <div className="list-actions">
        <button type="button" className="primary" onClick={() => setNaming(true)}>
          + New program
        </button>
      </div>
      {overviews && !overviews.length && (
        <p className="empty">A program is a rotation of workouts. Make one and Today will offer its Next up.</p>
      )}
      <ul className="cards" aria-label="Programs">
        {overviews?.map((o) => (
          <li key={o.program.id}>
            <Link to={`/programs/${o.program.id}`} className="card program-card">
              <p className="card-title">{o.program.name}</p>
              <p className="card-sub">{nextUpLabel(o)}</p>
              <RotationChips overview={o} />
            </Link>
          </li>
        ))}
      </ul>

      {naming && (
        <NameSheet
          title="New program"
          label="Program name"
          submitLabel="Create program"
          onClose={() => setNaming(false)}
          onSubmit={async (name) => {
            const program = await createProgram(name)
            navigate(`/programs/${program.id}`)
          }}
        />
      )}
    </>
  )
}
