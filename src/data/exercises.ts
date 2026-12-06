import { db } from './db'
import { deleteRecord, getRecord, listRecords, saveRecord } from './records'
import { isSameName, matchName } from '../exercises/matching'
import type { Exercise, Workout } from './types'

/** Where an Exercise is used: the Workouts that plan it and how many Sessions logged it. */
export interface ExerciseUsage {
  workouts: Workout[]
  sessions: number
}

const UNUSED: ExerciseUsage = { workouts: [], sessions: 0 }

/** The lifter's Exercises, A to Z. */
export async function listExercises(): Promise<Exercise[]> {
  const all = await listRecords('exercises')
  return all.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

/** Usage of every Exercise that is used anywhere, keyed by Exercise id. */
export async function exerciseUsage(): Promise<Map<string, ExerciseUsage>> {
  const [workouts, sessions] = await Promise.all([listRecords('workouts'), listRecords('sessions')])
  const usage = new Map<string, ExerciseUsage>()
  const entry = (id: string) => {
    let u = usage.get(id)
    if (!u) usage.set(id, (u = { workouts: [], sessions: 0 }))
    return u
  }
  for (const w of [...workouts].sort((a, b) => a.name.localeCompare(b.name))) {
    for (const id of new Set(w.plannedExercises.map((p) => p.exerciseId))) entry(id).workouts.push(w)
  }
  for (const s of sessions) {
    for (const id of new Set(s.exercises.map((e) => e.exerciseId))) entry(id).sessions++
  }
  return usage
}

export async function usageOf(id: string): Promise<ExerciseUsage> {
  return (await exerciseUsage()).get(id) ?? UNUSED
}

export type AddExerciseResult =
  | { kind: 'existing'; exercise: Exercise }
  | { kind: 'near'; exercise: Exercise }
  | { kind: 'created'; exercise: Exercise }

/**
 * Add an Exercise by name, through the near-duplicate guard. A same-name
 * match returns the existing Exercise; a near match returns it as a warning
 * unless `anyway` is set (the second tap); otherwise a new one is created.
 */
export async function addExercise(name: string, { anyway = false } = {}): Promise<AddExerciseResult> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('An exercise needs a name')
  const match = matchName(trimmed, await listRecords('exercises'))
  if (match.kind === 'same') return { kind: 'existing', exercise: match.exercise }
  if (match.kind === 'near' && !anyway) return { kind: 'near', exercise: match.exercise }
  return { kind: 'created', exercise: await saveRecord('exercises', { name: trimmed }) }
}

export type RenameResult = { ok: true; exercise: Exercise } | { ok: false; conflict: Exercise }

/** Rename, refused when the new name is the same name as another Exercise. */
export async function renameExercise(id: string, name: string): Promise<RenameResult> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('An exercise needs a name')
  const exercise = await getRecord('exercises', id)
  if (!exercise) throw new Error('No such exercise')
  const others = (await listRecords('exercises')).filter((e) => e.id !== id)
  const conflict = others.find((e) => isSameName(e.name, trimmed))
  if (conflict) return { ok: false, conflict }
  return { ok: true, exercise: await saveRecord('exercises', { ...exercise, name: trimmed }) }
}

/** Delete (tombstone) an Exercise. Refused while any Workout or Session uses it. */
export async function deleteExercise(id: string): Promise<void> {
  await db.transaction('rw', [db.exercises, db.workouts, db.sessions, db.outbox], async () => {
    const usage = await usageOf(id)
    if (usage.workouts.length || usage.sessions) throw new Error('This exercise is still used')
    await deleteRecord('exercises', id)
  })
}

/**
 * Merge a near-duplicate into the Exercise to keep: every Planned Exercise
 * and Session that used `dropId` now uses `keepId` (Sessions take the kept
 * name too, so history reads as one Exercise), and `dropId` is deleted.
 */
export async function mergeExercises(dropId: string, keepId: string): Promise<void> {
  if (dropId === keepId) throw new Error('Pick two different exercises')
  await db.transaction('rw', [db.exercises, db.workouts, db.sessions, db.outbox], async () => {
    const keep = await getRecord('exercises', keepId)
    const drop = await getRecord('exercises', dropId)
    if (!keep || !drop) throw new Error('No such exercise')

    for (const w of await listRecords('workouts')) {
      if (!w.plannedExercises.some((p) => p.exerciseId === dropId)) continue
      await saveRecord('workouts', {
        ...w,
        plannedExercises: w.plannedExercises.map((p) => (p.exerciseId === dropId ? { ...p, exerciseId: keepId } : p)),
      })
    }
    for (const s of await listRecords('sessions')) {
      if (!s.exercises.some((e) => e.exerciseId === dropId)) continue
      await saveRecord('sessions', {
        ...s,
        exercises: s.exercises.map((e) =>
          e.exerciseId === dropId ? { ...e, exerciseId: keepId, exerciseName: keep.name } : e,
        ),
      })
    }
    await deleteRecord('exercises', dropId)
  })
}
