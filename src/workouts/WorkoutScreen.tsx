import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Header } from '../screens/Header'
import { Sheet } from '../components/Sheet'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { ExercisePicker } from '../exercises/ExercisePicker'
import {
  addPlannedExercise,
  deleteWorkout,
  duplicateWorkout,
  getWorkout,
  listExercises,
  renameWorkout,
  swapExercise,
  useLive,
} from '../data'
import { PlannedCards } from './PlannedCards'
import { PlanSheet } from './PlanSheet'

type Open =
  | { kind: 'edit'; id: string }
  | { kind: 'swap'; id: string }
  | { kind: 'add' }
  | { kind: 'menu' }
  | { kind: 'rename' }
  | { kind: 'delete' }

export function exerciseCount(n: number): string {
  return n === 1 ? '1 exercise' : `${n} exercises`
}

/** The workout builder: a list of cards, an edit sheet per card, a header menu. */
export function WorkoutScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  // null once loaded and missing, so "not found" doesn't flash while loading.
  const workout = useLive(async () => (await getWorkout(id)) ?? null, [id])
  const exercises = useLive(listExercises)
  const names = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e.name])), [exercises])
  const [open, setOpen] = useState<Open>()
  const close = useCallback(() => setOpen(undefined), [])

  const back = (
    <Link to="/workouts" className="header-button">
      ‹ Workouts
    </Link>
  )

  if (workout === undefined) return <Header title="" left={back} />
  if (workout === null) {
    return (
      <>
        <Header title="Workout" left={back} />
        <p className="empty">This workout was deleted.</p>
      </>
    )
  }

  const planned = workout.plannedExercises
  const editingIndex = open?.kind === 'edit' ? planned.findIndex((p) => p.id === open.id) : -1
  const editing = planned[editingIndex]
  const inWorkout = new Set(planned.map((p) => p.exerciseId))

  return (
    <>
      <Header
        title={workout.name}
        left={back}
        right={
          <button type="button" className="link-button header-menu" aria-label="Workout menu" onClick={() => setOpen({ kind: 'menu' })}>
            ⋯
          </button>
        }
      />
      <p className="workout-count muted">{exerciseCount(planned.length)}</p>
      <PlannedCards workout={workout} names={names} onOpen={(p) => setOpen({ kind: 'edit', id: p.id })} />
      <div className="page-actions">
        <button type="button" className="primary" onClick={() => setOpen({ kind: 'add' })}>
          + Add exercise
        </button>
        {planned.length > 1 && <p className="muted">Tap a card to change its target. Drag ⋮⋮ to reorder.</p>}
      </div>

      {editing && (
        <PlanSheet
          key={editing.id}
          workoutId={workout.id}
          planned={editing}
          name={names.get(editing.exerciseId) ?? 'Exercise'}
          index={editingIndex}
          count={planned.length}
          onSwap={() => setOpen({ kind: 'swap', id: editing.id })}
          onClose={close}
        />
      )}

      {open?.kind === 'add' && (
        <Sheet title="Add exercise" onClose={close} tall>
          <ExercisePicker
            marked={inWorkout}
            onPick={async (exercise) => {
              const added = await addPlannedExercise(workout.id, exercise.id)
              setOpen({ kind: 'edit', id: added.id })
            }}
          />
        </Sheet>
      )}

      {open?.kind === 'swap' && (
        <Sheet title="Swap exercise" onClose={() => setOpen({ kind: 'edit', id: open.id })} tall>
          <ExercisePicker
            marked={inWorkout}
            onPick={async (exercise) => {
              await swapExercise(workout.id, open.id, exercise.id)
              setOpen({ kind: 'edit', id: open.id })
            }}
          />
        </Sheet>
      )}

      {open?.kind === 'menu' && (
        <Sheet title={workout.name} onClose={close}>
          <div className="menu-actions">
            <button type="button" className="secondary" onClick={() => setOpen({ kind: 'rename' })}>
              Rename
            </button>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                const copy = await duplicateWorkout(workout.id)
                close()
                navigate(`/workouts/${copy.id}`)
              }}
            >
              Duplicate
            </button>
            <button type="button" className="secondary" onClick={() => setOpen({ kind: 'delete' })}>
              Delete workout
            </button>
          </div>
        </Sheet>
      )}

      {open?.kind === 'rename' && <RenameSheet key={workout.id} name={workout.name} workoutId={workout.id} onClose={close} />}

      {open?.kind === 'delete' && (
        <ConfirmSheet
          title={`Delete ${workout.name}?`}
          message="Past sessions keep everything they logged. Programs skip it from now on."
          confirmLabel="Delete"
          onConfirm={async () => {
            await deleteWorkout(workout.id)
            navigate('/workouts', { replace: true })
          }}
          onClose={close}
        />
      )}
    </>
  )
}

function RenameSheet({ workoutId, name, onClose }: { workoutId: string; name: string; onClose: () => void }) {
  const [value, setValue] = useState(name)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!value.trim()) return
    await renameWorkout(workoutId, value)
    onClose()
  }
  return (
    <Sheet title="Rename workout" onClose={onClose}>
      <form className="section" onSubmit={submit}>
        <label className="field">
          <span>Name</span>
          <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} autoCapitalize="words" autoFocus />
        </label>
        <button type="submit" className="primary" disabled={!value.trim()}>
          Save
        </button>
      </form>
    </Sheet>
  )
}
