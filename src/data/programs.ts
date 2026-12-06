import { db } from './db'
import { deleteRecord, getRecord, listRecords, newId, saveRecord } from './records'
import { lastDoneSession, nextUpWorkoutId } from '../programs/nextUp'
import type { Program, Session, Workout } from './types'

/** A Program as screens show it: its live workouts in order, Next up and Last done. */
export interface ProgramOverview {
  program: Program
  /** The rotation without deleted workouts, in order. */
  workouts: Workout[]
  nextUp?: Workout
  /** The program's most recently finished Session. */
  lastDone?: Session
}

function byName<T extends { name: string }>(a: T, b: T): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
}

function cleanName(name: string, what: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new Error(`A ${what} needs a name`)
  return trimmed
}

async function mustGet(id: string): Promise<Program> {
  const program = await getRecord('programs', id)
  if (!program) throw new Error('No such program')
  return program
}

/** Build an overview from already-read records (pure). */
export function overviewOf(program: Program, workoutsById: ReadonlyMap<string, Workout>, sessions: Session[]): ProgramOverview {
  const live = new Set(workoutsById.keys())
  const nextId = nextUpWorkoutId(program, sessions, live)
  return {
    program,
    workouts: program.workoutIds.flatMap((id) => workoutsById.get(id) ?? []),
    nextUp: nextId ? workoutsById.get(nextId) : undefined,
    lastDone: lastDoneSession(program, sessions),
  }
}

async function readAll() {
  const [programs, workouts, sessions] = await Promise.all([
    listRecords('programs'),
    listRecords('workouts'),
    listRecords('sessions'),
  ])
  return { programs, workoutsById: new Map(workouts.map((w) => [w.id, w])), sessions }
}

/** The lifter's Programs, A to Z, each with its rotation and Next up. */
export async function listProgramOverviews(): Promise<ProgramOverview[]> {
  const { programs, workoutsById, sessions } = await readAll()
  return programs.sort(byName).map((p) => overviewOf(p, workoutsById, sessions))
}

/** One Program's overview, or undefined if it is missing or deleted. */
export async function getProgramOverview(id: string): Promise<ProgramOverview | undefined> {
  const program = await getRecord('programs', id)
  if (!program) return undefined
  const { workoutsById, sessions } = await readAll()
  return overviewOf(program, workoutsById, sessions)
}

export async function createProgram(name: string): Promise<Program> {
  return saveRecord('programs', { name: cleanName(name, 'program'), workoutIds: [] })
}

export async function renameProgram(id: string, name: string): Promise<Program> {
  const program = await mustGet(id)
  return saveRecord('programs', { ...program, name: cleanName(name, 'program') })
}

/**
 * Duplicate a Program as "<name> copy". Its workouts are copied too, as
 * independent Workouts with the same names (and fresh planned exercise ids),
 * so editing the copy never changes the original. Deleted workouts are left out.
 */
export async function duplicateProgram(id: string): Promise<Program> {
  return db.transaction('rw', [db.programs, db.workouts, db.outbox], async () => {
    const program = await mustGet(id)
    const workoutIds: string[] = []
    for (const workoutId of program.workoutIds) {
      const workout = await getRecord('workouts', workoutId)
      if (!workout) continue
      const copy = await saveRecord('workouts', {
        name: workout.name,
        plannedExercises: workout.plannedExercises.map((p) => ({ ...p, id: newId() })),
      })
      workoutIds.push(copy.id)
    }
    return saveRecord('programs', { name: `${program.name} copy`, workoutIds })
  })
}

/** Delete (tombstone) a Program. Its workouts and Sessions are kept. */
export async function deleteProgram(id: string): Promise<void> {
  await deleteRecord('programs', id)
}

/** Append an existing Workout to the rotation. A workout is only in a program once. */
export async function addWorkoutToProgram(programId: string, workoutId: string): Promise<Program> {
  const program = await mustGet(programId)
  if (program.workoutIds.includes(workoutId)) return program
  return saveRecord('programs', { ...program, workoutIds: [...program.workoutIds, workoutId] })
}

/** Create an empty Workout and append it to the program's rotation. */
export async function addNewWorkoutToProgram(programId: string, name: string): Promise<Workout> {
  return db.transaction('rw', [db.programs, db.workouts, db.outbox], async () => {
    const program = await mustGet(programId)
    const workout = await saveRecord('workouts', { name: cleanName(name, 'workout'), plannedExercises: [] })
    await saveRecord('programs', { ...program, workoutIds: [...program.workoutIds, workout.id] })
    return workout
  })
}

/** Take a Workout out of the rotation. The workout itself is kept. */
export async function removeWorkoutFromProgram(programId: string, workoutId: string): Promise<Program> {
  const program = await mustGet(programId)
  return saveRecord('programs', { ...program, workoutIds: program.workoutIds.filter((id) => id !== workoutId) })
}

/**
 * Reorder the live (shown) workouts: move the one at `from` to `to`, both
 * counted among live ids only. Deleted ids keep their slots, so Next up still
 * skips past them correctly. Pure.
 */
export function moveLive(workoutIds: string[], live: ReadonlySet<string>, from: number, to: number): string[] {
  const shown = workoutIds.filter((id) => live.has(id))
  if (from < 0 || from >= shown.length || to < 0 || to >= shown.length || from === to) return workoutIds
  const [moved] = shown.splice(from, 1)
  shown.splice(to, 0, moved)
  let i = 0
  return workoutIds.map((id) => (live.has(id) ? shown[i++] : id))
}

/** Move a workout in the rotation, by position among the program's live workouts. */
export async function moveWorkoutInProgram(programId: string, from: number, to: number): Promise<Program> {
  return db.transaction('rw', [db.programs, db.workouts, db.outbox], async () => {
    const program = await mustGet(programId)
    const live = new Set((await listRecords('workouts')).map((w) => w.id))
    const workoutIds = moveLive(program.workoutIds, live, from, to)
    if (workoutIds === program.workoutIds) return program
    return saveRecord('programs', { ...program, workoutIds })
  })
}

/** The lifter's Workouts, A to Z, for the Add a workout sheet. */
export async function listWorkoutsByName(): Promise<Workout[]> {
  return (await listRecords('workouts')).sort(byName)
}
