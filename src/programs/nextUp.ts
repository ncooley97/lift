import type { Program, Session } from '../data/types'

/**
 * A Program's Next up workout id: the one after the workout of the program's
 * most recently finished Session, wrapping round; the first if none. Only
 * Sessions started from this program count. Workout ids not in `liveWorkoutIds`
 * (deleted workouts) are skipped. Undefined when the program has no workouts.
 */
export function nextUpWorkoutId(
  program: Program,
  sessions: Session[],
  liveWorkoutIds: ReadonlySet<string>,
): string | undefined {
  const rotation = program.workoutIds.filter((id) => liveWorkoutIds.has(id))
  if (rotation.length === 0) return undefined
  const last = lastDoneSession(program, sessions)
  if (!last) return rotation[0]
  // Position in the full list, so a deleted workout after the last one is skipped.
  const at = program.workoutIds.indexOf(last.workoutId)
  if (at === -1) return rotation[0]
  for (let step = 1; step <= program.workoutIds.length; step++) {
    const id = program.workoutIds[(at + step) % program.workoutIds.length]
    if (liveWorkoutIds.has(id)) return id
  }
  return rotation[0]
}

/** The program's most recently finished, not deleted, Session. */
export function lastDoneSession(program: Program, sessions: Session[]): Session | undefined {
  let last: Session | undefined
  for (const s of sessions) {
    if (s.deleted || s.status !== 'finished' || s.programId !== program.id) continue
    if (!last || (s.finishedAt ?? 0) > (last.finishedAt ?? 0)) last = s
  }
  return last
}
