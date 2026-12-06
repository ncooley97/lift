// Pure per-exercise operations on a Session (#18): notes, skip, extra sets.
// Screens call these, then save the result through src/data.
import type { Session, SessionExercise } from '../data/types'
import { isLogged, type Cell } from './ops'

function updateExercise(session: Session, x: number, fn: (e: SessionExercise) => SessionExercise): Session {
  return { ...session, exercises: session.exercises.map((e, i) => (i === x ? fn(e) : e)) }
}

/** A set beyond the target's planned count: one the lifter added with "+". */
export function isAddedSet(exercise: SessionExercise, i: number): boolean {
  return i >= exercise.target.sets
}

/**
 * Remove set is offered only on an added, still-empty set. A finished Session
 * being edited keeps only logged sets, so there any empty set was added back
 * with "+" and can be removed again.
 */
export function canRemoveSet(session: Session, at: Cell): boolean {
  const exercise = session.exercises[at.exercise]
  const set = exercise?.sets[at.set]
  if (!set || isLogged(set)) return false
  return isAddedSet(exercise, at.set) || session.status === 'finished'
}

/** "+" at the end of a row: one more empty set. */
export function addSet(session: Session, x: number): Session {
  return updateExercise(session, x, (e) => ({ ...e, sets: [...e.sets, {}] }))
}

/** Remove a set; refused (unchanged) unless canRemoveSet allows it. */
export function removeSet(session: Session, at: Cell): Session {
  if (!canRemoveSet(session, at)) return session
  return updateExercise(session, at.exercise, (e) => ({ ...e, sets: e.sets.filter((_, i) => i !== at.set) }))
}

/** Save a Note, trimmed; an empty note clears it. */
export function setNote(session: Session, x: number, note: string): Session {
  return updateExercise(session, x, (e) => ({ ...e, note: note.trim() }))
}

/** Skip or unskip an exercise. Its logged sets stay. */
export function setSkipped(session: Session, x: number, skipped: boolean): Session {
  return updateExercise(session, x, (e) => ({ ...e, skipped }))
}
