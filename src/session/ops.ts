// Pure operations on a Session value. Screens call these, then save the
// result through src/data. Nothing here touches the store.
import type { LoggedSet, Session, SessionExercise, Target } from '../data/types'

/** A set's place in the grid: exercise row and set column. */
export interface Cell {
  exercise: number
  set: number
}

/** What the set sheet logs: empty weight means bodyweight. */
export interface SetValues {
  weight?: number
  reps?: number
}

/** A set counts as logged once it has reps. */
export function isLogged(set: LoggedSet | undefined): boolean {
  return set?.reps !== undefined
}

/** A logged set with fewer reps than the target minimum (yellow). */
export function belowTarget(set: LoggedSet, target: Target): boolean {
  return isLogged(set) && (set.reps ?? 0) < target.min
}

function updateSet(session: Session, at: Cell, fn: (set: LoggedSet) => LoggedSet): Session {
  return {
    ...session,
    exercises: session.exercises.map((e, x) =>
      x !== at.exercise ? e : { ...e, sets: e.sets.map((s, i) => (i === at.set ? fn(s) : s)) },
    ),
  }
}

/**
 * Log a set. A set that was already logged keeps its first loggedAt, so an
 * edit doesn't count as a new set (the rest timer only follows new sets).
 * Throws without reps: a logged set needs reps.
 */
export function logSet(session: Session, at: Cell, values: SetValues, now: number): Session {
  if (values.reps === undefined) throw new Error('A logged set needs reps')
  return updateSet(session, at, (s) => {
    const set: LoggedSet = { reps: values.reps, loggedAt: isLogged(s) ? (s.loggedAt ?? now) : now }
    if (values.weight !== undefined) set.weight = values.weight
    return set
  })
}

/** Empty a set, keeping its column. */
export function clearSet(session: Session, at: Cell): Session {
  return updateSet(session, at, () => ({}))
}

/** The next set: first unlogged set of the first non-skipped exercise that has one. */
export function nextCell(session: Session): Cell | undefined {
  for (let x = 0; x < session.exercises.length; x++) {
    const e = session.exercises[x]
    if (e.skipped) continue
    const i = e.sets.findIndex((s) => !isLogged(s))
    if (i >= 0) return { exercise: x, set: i }
  }
  return undefined
}

/** Unlogged sets of exercises that aren't skipped: what Finish leaves out. */
export function emptySetCount(session: Session): number {
  return session.exercises.reduce((n, e) => (e.skipped ? n : n + e.sets.filter((s) => !isLogged(s)).length), 0)
}

/** Every set is logged or its exercise skipped: Finish turns green. */
export function allDone(session: Session): boolean {
  return emptySetCount(session) === 0
}

/** Logged sets in the whole Session. */
export function loggedSetCount(session: Session): number {
  return session.exercises.reduce((n, e) => n + e.sets.filter(isLogged).length, 0)
}

/**
 * Finish: drop every empty set and mark the Session finished. A Session that
 * was already finished (edited from History) keeps its first finishedAt.
 */
export function finishSession(session: Session, now: number): Session {
  return {
    ...session,
    status: 'finished',
    finishedAt: session.finishedAt ?? now,
    exercises: session.exercises.map((e) => ({ ...e, sets: e.sets.filter(isLogged) })),
  }
}

/** Last time's set for column i: that session's set i, or its last set if it had fewer. */
export function lastTimeSet(last: LoggedSet[] | undefined, i: number): LoggedSet | undefined {
  if (!last?.length) return undefined
  return last[Math.min(i, last.length - 1)]
}

/**
 * What the set sheet opens with: the set itself if logged; else the nearest
 * earlier logged set of this exercise in this Session; else last time's set.
 */
export function prefill(exercise: SessionExercise, i: number, last: LoggedSet[] | undefined): SetValues {
  const pick = (s: LoggedSet | undefined): SetValues => (s ? { weight: s.weight, reps: s.reps } : {})
  const own = exercise.sets[i]
  if (isLogged(own)) return pick(own)
  for (let j = Math.min(i, exercise.sets.length) - 1; j >= 0; j--) {
    if (isLogged(exercise.sets[j])) return pick(exercise.sets[j])
  }
  return pick(lastTimeSet(last, i))
}

/** Elapsed time as a clock: `4:05`, `1:02:09`. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** Elapsed time in words for cards: `12 min`, `1 h 5 min`. */
export function formatMinutes(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}
