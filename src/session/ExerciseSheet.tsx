import { Sheet } from '../components/Sheet'
import { formatTarget, type SessionExercise } from '../data'

/** The "⋯" sheet for one exercise in the grid: Note and Skip/Unskip. */
export function ExerciseSheet({
  exercise,
  onNote,
  onSkip,
  onClose,
}: {
  exercise: SessionExercise
  onNote: () => void
  onSkip: (skipped: boolean) => void
  onClose: () => void
}) {
  return (
    <Sheet title={exercise.exerciseName} onClose={onClose}>
      <p className="sheet-message">
        Target {formatTarget(exercise.target)}
        {exercise.skipped ? ' · skipped' : ''}
      </p>
      {exercise.note && <p className="note-current">{exercise.note}</p>}
      <div className="exercise-actions">
        <button type="button" className="secondary" onClick={onNote}>
          {exercise.note ? 'Edit note' : 'Add note'}
        </button>
        <button type="button" className="secondary" onClick={() => onSkip(!exercise.skipped)}>
          {exercise.skipped ? 'Unskip exercise' : 'Skip exercise'}
        </button>
      </div>
      {!exercise.skipped && (
        <p className="muted">A skipped exercise counts as done for Finish; its logged sets are kept.</p>
      )}
    </Sheet>
  )
}
