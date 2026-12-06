import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Header } from '../screens/Header'
import { Sheet } from '../components/Sheet'
import { createWorkout, listWorkouts, useLive, type Workout } from '../data'
import { exerciseCount } from './WorkoutScreen'

/** Workouts tab: every Workout by name with its exercise count, and + New workout. */
export function WorkoutsScreen() {
  const workouts = useLive(listWorkouts)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <Header title="Workouts" />
      <div className="list-actions">
        <button type="button" className="primary" onClick={() => setCreating(true)}>
          + New workout
        </button>
      </div>
      {workouts && !workouts.length && (
        <p className="empty">Your workouts show here, such as “D1 Crunch”. Start one with + New workout.</p>
      )}
      <ul className="cards" aria-label="Workouts">
        {workouts?.map((w) => (
          <li key={w.id}>
            <Link to={`/workouts/${w.id}`} className="card">
              <p className="card-title">{w.name}</p>
              <p className="card-sub">{exerciseCount(w.plannedExercises.length)}</p>
            </Link>
          </li>
        ))}
      </ul>
      {creating && <NewWorkoutSheet workouts={workouts ?? []} onClose={() => setCreating(false)} />}
    </>
  )
}

/** + New workout: Empty or Copy of another, then a name, then open it. */
function NewWorkoutSheet({ workouts, onClose }: { workouts: Workout[]; onClose: () => void }) {
  const navigate = useNavigate()
  const [step, setStep] = useState<{ copyFrom?: Workout }>()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const choose = (copyFrom?: Workout) => {
    setStep({ copyFrom })
    setName(copyFrom ? `${copyFrom.name} copy` : '')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const workout = await createWorkout(name, step?.copyFrom?.id)
    navigate(`/workouts/${workout.id}`)
  }

  if (!step) {
    return (
      <Sheet title="New workout" onClose={onClose} tall={workouts.length > 4}>
        <button type="button" className="primary" onClick={() => choose()}>
          Empty workout
        </button>
        {workouts.length > 0 && (
          <div className="section">
            <h3>Or copy of</h3>
            <ul className="list" aria-label="Copy of">
              {workouts.map((w) => (
                <li key={w.id}>
                  <button type="button" className="row" onClick={() => choose(w)}>
                    <div className="row-title">{w.name}</div>
                    <div className="row-sub">{exerciseCount(w.plannedExercises.length)}</div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Sheet>
    )
  }

  return (
    <Sheet title={step.copyFrom ? `Copy of ${step.copyFrom.name}` : 'New workout'} onClose={onClose}>
      <form className="section" onSubmit={submit}>
        <label className="field">
          <span>Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. D1 Home"
            maxLength={80}
            autoCapitalize="words"
            autoFocus
          />
        </label>
        <button type="submit" className="primary" disabled={!name.trim() || busy}>
          Create workout
        </button>
      </form>
    </Sheet>
  )
}
