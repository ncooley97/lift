import { db } from './db'
import { getRecord, listRecords, saveRecord } from './records'
import type { Session } from './types'

/** The lifter's one in-progress Session, if any. */
export async function getInProgressSession(): Promise<Session | undefined> {
  const open = await db.sessions.where('status').equals('in_progress').toArray()
  return open.filter((s) => !s.deleted).sort((a, b) => b.startedAt - a.startedAt)[0]
}

/**
 * Start a Session of a Workout, copying its targets and setup cues so later
 * edits to the Workout never rewrite it. There is one in-progress Session per
 * lifter: if one is already running it is returned unchanged.
 */
export async function startSession(workoutId: string, programId?: string): Promise<Session> {
  const running = await getInProgressSession()
  if (running) return running
  const workout = await getRecord('workouts', workoutId)
  if (!workout) throw new Error(`No workout ${workoutId}`)
  const names = new Map((await listRecords('exercises')).map((e) => [e.id, e.name]))
  return saveRecord('sessions', {
    workoutId,
    programId,
    workoutName: workout.name,
    status: 'in_progress',
    startedAt: Date.now(),
    exercises: workout.plannedExercises.map((p) => ({
      plannedExerciseId: p.id,
      exerciseId: p.exerciseId,
      exerciseName: names.get(p.exerciseId) ?? 'Exercise',
      target: { sets: p.sets, min: p.min, max: p.max, unit: p.unit, perSide: p.perSide },
      setupCue: p.setupCue,
      skipped: false,
      note: '',
      sets: Array.from({ length: p.sets }, () => ({})),
    })),
  })
}
