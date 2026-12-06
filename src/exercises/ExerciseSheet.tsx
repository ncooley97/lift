import { useState, type FormEvent } from 'react'
import { Sheet } from '../components/Sheet'
import { deleteExercise, mergeExercises, renameExercise, type Exercise, type ExerciseUsage } from '../data'

/** One Exercise: rename, see where it's used, merge a lookalike, delete when unused. */
export function ExerciseSheet({
  exercise,
  usage,
  lookalikes,
  alreadyExisted,
  onClose,
}: {
  exercise: Exercise
  usage?: ExerciseUsage
  lookalikes: Exercise[]
  alreadyExisted?: boolean
  onClose: () => void
}) {
  const [name, setName] = useState(exercise.name)
  const [renameError, setRenameError] = useState('')
  const [merging, setMerging] = useState<{ other: Exercise; keep?: Exercise }>()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const workouts = usage?.workouts ?? []
  const sessions = usage?.sessions ?? 0
  const used = workouts.length > 0 || sessions > 0
  const changed = name.trim() !== '' && name.trim() !== exercise.name

  const rename = async (e: FormEvent) => {
    e.preventDefault()
    if (!changed) return
    const result = await renameExercise(exercise.id, name)
    if (result.ok) setRenameError('')
    else setRenameError(`“${result.conflict.name}” already exists. Merge them instead.`)
  }

  const merge = async () => {
    if (!merging?.keep) return
    const drop = merging.keep.id === exercise.id ? merging.other : exercise
    await mergeExercises(drop.id, merging.keep.id)
    onClose()
  }

  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true)
    await deleteExercise(exercise.id)
    onClose()
  }

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      {alreadyExisted && <p className="notice">Already in your list, so nothing new was added.</p>}

      <form className="section" onSubmit={rename}>
        <label className="field">
          <span>Name</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setRenameError('')
            }}
            maxLength={80}
            autoCapitalize="words"
          />
        </label>
        {renameError && (
          <p className="error" role="alert">
            {renameError}
          </p>
        )}
        {changed && (
          <button type="submit" className="primary">
            Rename
          </button>
        )}
      </form>

      <div className="section">
        <h3>Used in</h3>
        {workouts.length ? (
          <div className="chips">
            {workouts.map((w) => (
              <span key={w.id} className="chip">
                {w.name}
              </span>
            ))}
          </div>
        ) : (
          <p className="muted">Not in any workout</p>
        )}
        {sessions > 0 && <p className="muted">Logged in {sessions === 1 ? '1 session' : `${sessions} sessions`}</p>}
      </div>

      {lookalikes.map((other) => (
        <div key={other.id} className="section">
          <div className="warning">
            Looks like <b>{other.name}</b>. Merging moves its workouts and history to the one you keep and deletes the other.
          </div>
          {merging?.other.id === other.id ? (
            <>
              <p className="muted">Which name do you keep?</p>
              <div className="choice">
                {[exercise, other].map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className={merging.keep?.id === e.id ? 'secondary selected' : 'secondary'}
                    aria-pressed={merging.keep?.id === e.id}
                    onClick={() => setMerging({ other, keep: e })}
                  >
                    {e.name}
                  </button>
                ))}
              </div>
              {merging.keep && (
                <button type="button" className="primary" onClick={merge}>
                  Merge into “{merging.keep.name}”
                </button>
              )}
            </>
          ) : (
            <button type="button" className="secondary" onClick={() => setMerging({ other })}>
              Merge with {other.name}
            </button>
          )}
        </div>
      ))}

      <div className="section">
        {used ? (
          <p className="muted">It's in use, so it can't be deleted. Remove it from its workouts or merge it first.</p>
        ) : (
          <button type="button" className="secondary" onClick={remove}>
            {confirmDelete ? 'Tap again to delete' : 'Delete exercise'}
          </button>
        )}
      </div>
    </Sheet>
  )
}
