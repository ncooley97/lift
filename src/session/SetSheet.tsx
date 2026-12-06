import { useState } from 'react'
import { Sheet } from '../components/Sheet'
import { Stepper } from '../components/Stepper'
import { formatSet, formatTarget, type LoggedSet, type SessionExercise } from '../data'
import { isLogged, lastTimeSet, prefill, type SetValues } from './ops'

/** Tap a cell: weight and reps with steppers, then Log set or Clear. */
export function SetSheet({
  exercise,
  set,
  last,
  onLog,
  onClear,
  onRemove,
  onClose,
}: {
  exercise: SessionExercise
  set: number
  last?: LoggedSet[]
  onLog: (values: SetValues) => void
  onClear: () => void
  /** Only for an added, still-empty set (#18). */
  onRemove?: () => void
  onClose: () => void
}) {
  const [values, setValues] = useState(() => prefill(exercise, set, last))
  const lastSet = lastTimeSet(last, set)
  const logged = isLogged(exercise.sets[set])

  return (
    <Sheet title={`${exercise.exerciseName} · set ${set + 1}`} onClose={onClose}>
      <p className="sheet-message">
        Target {formatTarget(exercise.target)} · last time {lastSet ? formatSet(lastSet) : 'none'}
      </p>
      <div className="set-inputs">
        <Stepper
          label="Weight"
          value={values.weight}
          onChange={(weight) => setValues((v) => ({ ...v, weight }))}
          step={5}
          decimals
          allowEmpty
          placeholder="BW"
        />
        <Stepper
          label="Reps"
          value={values.reps}
          onChange={(reps) => setValues((v) => ({ ...v, reps }))}
          allowEmpty
        />
      </div>
      <p className="muted">Weight in lb; leave it empty for bodyweight.</p>
      <div className="sheet-actions">
        {onRemove && (
          <button type="button" className="secondary" onClick={onRemove}>
            Remove set
          </button>
        )}
        {logged && (
          <button type="button" className="secondary" onClick={onClear}>
            Clear
          </button>
        )}
        <button type="button" className="primary" disabled={values.reps === undefined} onClick={() => onLog(values)}>
          Log set
        </button>
      </div>
    </Sheet>
  )
}
