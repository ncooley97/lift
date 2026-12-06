import { useState, type ReactNode } from 'react'
import { saveSession, type Session, type SessionExercise } from '../data'
import { addSet, setNote, setSkipped } from './exerciseOps'
import { ExerciseSheet } from './ExerciseSheet'
import { NoteSheet } from './NoteSheet'

type Open = { kind: 'menu'; x: number } | { kind: 'note'; x: number }

/**
 * The per-exercise controls of the grid (#18): "+" and "⋯" at the end of each
 * row, and the exercise and Note sheets they open. Every change is saved as it
 * happens, whether the Session is in progress or finished and being edited.
 */
export function useExerciseControls(
  session: Session | null | undefined,
  lastTime: Map<string, SessionExercise> | undefined,
): { rowEnd: (x: number) => ReactNode; sheets: ReactNode; lastNote: (x: number) => string | undefined } {
  const [open, setOpen] = useState<Open>()
  if (!session) return { rowEnd: () => null, sheets: null, lastNote: () => undefined }

  const close = () => setOpen(undefined)
  const lastNote = (x: number) => lastTime?.get(session.exercises[x]?.exerciseId)?.note || undefined
  const save = (next: Session) => saveSession(next)

  const rowEnd = (x: number) => {
    const e = session.exercises[x]
    return (
      <div className="row-controls">
        {!e.skipped && (
          <button type="button" className="row-control" aria-label={`Add a set to ${e.exerciseName}`} onClick={() => save(addSet(session, x))}>
            +
          </button>
        )}
        <button
          type="button"
          className="row-control"
          aria-label={`${e.exerciseName} options`}
          onClick={() => setOpen({ kind: 'menu', x })}
        >
          ⋯
        </button>
      </div>
    )
  }

  const exercise = open && session.exercises[open.x]
  let sheets: ReactNode = null
  if (open && exercise && open.kind === 'menu') {
    sheets = (
      <ExerciseSheet
        exercise={exercise}
        onNote={() => setOpen({ kind: 'note', x: open.x })}
        onSkip={async (skipped) => {
          close()
          await save(setSkipped(session, open.x, skipped))
        }}
        onClose={close}
      />
    )
  } else if (open && exercise && open.kind === 'note') {
    sheets = (
      <NoteSheet
        key={open.x}
        exercise={exercise}
        lastNote={lastNote(open.x)}
        onSave={async (note) => {
          close()
          await save(setNote(session, open.x, note))
        }}
        onClose={close}
      />
    )
  }

  return { rowEnd, sheets, lastNote }
}
