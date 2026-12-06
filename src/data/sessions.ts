import { db } from './db'
import { deleteRecord, getRecord, listRecords, saveRecord } from './records'
import type { Session, SessionExercise } from './types'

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

/** One Session by id, or undefined if missing or discarded. */
export function getSession(id: string): Promise<Session | undefined> {
  return getRecord('sessions', id)
}

/** Save a changed Session. The grid calls this on every change. */
export function saveSession(session: Session): Promise<Session> {
  return saveRecord('sessions', session)
}

/** Cancel: tombstone the Session so the discard syncs. */
export function discardSession(id: string): Promise<void> {
  return deleteRecord('sessions', id)
}

/** When a Session happened, for ordering: finishedAt, else startedAt. */
function sessionTime(s: Session): number {
  return s.finishedAt ?? s.startedAt
}

/**
 * Last time for an Exercise: its entry in the most recent other non-deleted
 * Session (any Workout, by finishedAt else startedAt) where it has a logged
 * set. Its sets are only the logged ones; its note is the hint for the Note sheet.
 */
export function lastTimeFor(
  sessions: Session[],
  exerciseId: string,
  excludeSessionId: string,
): SessionExercise | undefined {
  let best: { at: number; entry: SessionExercise } | undefined
  for (const s of sessions) {
    if (s.deleted || s.id === excludeSessionId) continue
    const entry = s.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((x) => x.reps !== undefined))
    if (!entry) continue
    const at = sessionTime(s)
    if (!best || at > best.at) best = { at, entry }
  }
  return best && { ...best.entry, sets: best.entry.sets.filter((x) => x.reps !== undefined) }
}

/** Last time for every Exercise in a Session, keyed by exerciseId. */
export async function lastTimeByExercise(session: Session): Promise<Map<string, SessionExercise>> {
  const sessions = await listRecords('sessions')
  const map = new Map<string, SessionExercise>()
  for (const e of session.exercises) {
    if (map.has(e.exerciseId)) continue
    const last = lastTimeFor(sessions, e.exerciseId, session.id)
    if (last) map.set(e.exerciseId, last)
  }
  return map
}


/** History (#20): finished, non-deleted Sessions, most recently finished first. */
export async function listFinishedSessions(): Promise<Session[]> {
  const finished = await db.sessions.where('status').equals('finished').toArray()
  return finished.filter((s) => !s.deleted).sort((a, b) => sessionTime(b) - sessionTime(a))
}

/** Delete a Session from History: tombstoned so the delete syncs. */
export function deleteSession(id: string): Promise<void> {
  return deleteRecord('sessions', id)
}
