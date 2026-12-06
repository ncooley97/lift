import { useState } from 'react'
import { Sheet } from '../components/Sheet'
import type { SessionExercise } from '../data'

/** The Note for one exercise in this Session, with last time's Note as a hint. */
export function NoteSheet({
  exercise,
  lastNote,
  onSave,
  onClose,
}: {
  exercise: SessionExercise
  lastNote?: string
  onSave: (note: string) => void
  onClose: () => void
}) {
  const [note, setNote] = useState(exercise.note)
  return (
    <Sheet title={`${exercise.exerciseName} · note`} onClose={onClose}>
      {lastNote && <p className="sheet-message note-last">Last time: {lastNote}</p>}
      <label className="field">
        Note
        <textarea
          className="note-input"
          value={note}
          rows={4}
          placeholder={lastNote || 'Band color, grip, form cues…'}
          onChange={(e) => setNote(e.target.value)}
          autoFocus
        />
      </label>
      <div className="sheet-actions">
        <button type="button" className="primary" onClick={() => onSave(note)}>
          Save note
        </button>
      </div>
    </Sheet>
  )
}
