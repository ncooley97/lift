import { db } from './db'
import { deleteRecord, getRecord, listRecords, newId, saveRecord } from './records'
import type { PlannedExercise, Target, Workout } from './types'

/** What a newly added Planned Exercise starts as: 3 × 8–12 reps. */
export const DEFAULT_TARGET: Target = { sets: 3, min: 8, max: 12, unit: 'reps', perSide: false }

/** The parts of a Planned Exercise the edit sheet changes. */
export type PlannedChange = Partial<Target> & { setupCue?: string }

function byName(a: Workout, b: Workout): number {
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
}

function cleanName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('A workout needs a name')
  return trimmed
}

/** The lifter's Workouts, sorted by name (D2 before D10). */
export async function listWorkouts(): Promise<Workout[]> {
  return (await listRecords('workouts')).sort(byName)
}

export async function getWorkout(id: string): Promise<Workout | undefined> {
  return getRecord('workouts', id)
}

/** Copies of Planned Exercises with fresh ids, so the copy is independent. */
function copyPlanned(list: PlannedExercise[]): PlannedExercise[] {
  return list.map((p) => ({ ...p, id: newId() }))
}

/** A new Workout, empty or a copy of another Workout's Planned Exercises. */
export async function createWorkout(name: string, copyFromId?: string): Promise<Workout> {
  const trimmed = cleanName(name)
  let plannedExercises: PlannedExercise[] = []
  if (copyFromId) {
    const source = await getRecord('workouts', copyFromId)
    if (!source) throw new Error('No such workout')
    plannedExercises = copyPlanned(source.plannedExercises)
  }
  return saveRecord('workouts', { name: trimmed, plannedExercises })
}

/** An independent copy named "<name> copy". */
export async function duplicateWorkout(id: string): Promise<Workout> {
  const source = await getRecord('workouts', id)
  if (!source) throw new Error('No such workout')
  return createWorkout(`${source.name} copy`, id)
}

/**
 * Delete (tombstone) a Workout. Past Sessions keep their copied targets and
 * name; Programs skip deleted workouts in their rotation.
 */
export async function deleteWorkout(id: string): Promise<void> {
  await deleteRecord('workouts', id)
}

/** Read, change and save a Workout in one transaction. */
async function edit(id: string, change: (w: Workout) => Partial<Workout>): Promise<Workout> {
  return db.transaction('rw', db.workouts, db.outbox, async () => {
    const workout = await getRecord('workouts', id)
    if (!workout) throw new Error('No such workout')
    return saveRecord('workouts', { ...workout, ...change(workout) })
  })
}

function editPlanned(
  workoutId: string,
  plannedId: string,
  change: (p: PlannedExercise) => PlannedExercise,
): Promise<Workout> {
  return edit(workoutId, (w) => {
    if (!w.plannedExercises.some((p) => p.id === plannedId)) throw new Error('No such planned exercise')
    return { plannedExercises: w.plannedExercises.map((p) => (p.id === plannedId ? change(p) : p)) }
  })
}

export async function renameWorkout(id: string, name: string): Promise<Workout> {
  const trimmed = cleanName(name)
  return edit(id, () => ({ name: trimmed }))
}

/**
 * Apply an edit-sheet change, keeping the target valid: at least 1 set and
 * 1 rep, max never below min. Raising min above max pushes max up; lowering
 * max below min stops at min. An empty setup cue is removed.
 */
export function applyChange(p: PlannedExercise, change: PlannedChange): PlannedExercise {
  const next: PlannedExercise = { ...p, ...change }
  next.sets = Math.max(1, Math.round(next.sets))
  next.min = Math.max(1, Math.round(next.min))
  next.max = Math.max(next.min, Math.round(next.max))
  if ('setupCue' in change) {
    const cue = change.setupCue?.trim()
    if (cue) next.setupCue = cue
    else delete next.setupCue
  }
  return next
}

/** Add an Exercise at the end of a Workout with the default target. */
export async function addPlannedExercise(workoutId: string, exerciseId: string): Promise<PlannedExercise> {
  const planned: PlannedExercise = { id: newId(), exerciseId, ...DEFAULT_TARGET }
  await edit(workoutId, (w) => ({ plannedExercises: [...w.plannedExercises, planned] }))
  return planned
}

export function updatePlannedExercise(workoutId: string, plannedId: string, change: PlannedChange): Promise<Workout> {
  return editPlanned(workoutId, plannedId, (p) => applyChange(p, change))
}

/** Swap in another Exercise, keeping the target and setup cue. */
export function swapExercise(workoutId: string, plannedId: string, exerciseId: string): Promise<Workout> {
  return editPlanned(workoutId, plannedId, (p) => ({ ...p, exerciseId }))
}

/** Move one item of a list to a new index (clamped to the list). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  if (from < 0 || from >= next.length) return next
  const [item] = next.splice(from, 1)
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item)
  return next
}

/** Move a Planned Exercise to a new position in its Workout. */
export function movePlannedExercise(workoutId: string, plannedId: string, toIndex: number): Promise<Workout> {
  return edit(workoutId, (w) => {
    const from = w.plannedExercises.findIndex((p) => p.id === plannedId)
    if (from === -1) throw new Error('No such planned exercise')
    return { plannedExercises: moveItem(w.plannedExercises, from, toIndex) }
  })
}

export function removePlannedExercise(workoutId: string, plannedId: string): Promise<Workout> {
  return edit(workoutId, (w) => ({ plannedExercises: w.plannedExercises.filter((p) => p.id !== plannedId) }))
}
