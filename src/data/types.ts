// Record shapes from the MVP spec (issue #10). Terms follow CONTEXT.md.

/** Fields every synced record carries. Deletes are soft (tombstones). */
export interface SyncedFields {
  /** Client-generated UUID. */
  id: string
  /** Client clock, ms since epoch, stamped on every write. */
  updatedAt: number
  /** Tombstone: true once deleted. Deleted records stay so sync is additive. */
  deleted: boolean
}

export interface Profile extends SyncedFields {
  name: string
}

export interface Exercise extends SyncedFields {
  name: string
}

export type TargetUnit = 'reps' | 'seconds' | 'steps'

export interface Target {
  sets: number
  min: number
  max: number
  unit: TargetUnit
  perSide: boolean
}

export interface PlannedExercise extends Target {
  id: string
  exerciseId: string
  setupCue?: string
}

export interface Workout extends SyncedFields {
  name: string
  plannedExercises: PlannedExercise[]
}

export interface Program extends SyncedFields {
  name: string
  workoutIds: string[]
}

export interface LoggedSet {
  /** lb; absent means bodyweight. */
  weight?: number
  reps?: number
  loggedAt?: number
}

export interface SessionExercise {
  plannedExerciseId: string
  exerciseId: string
  exerciseName: string
  /** Copied from the Workout when the Session starts. */
  target: Target
  setupCue?: string
  skipped: boolean
  note: string
  sets: LoggedSet[]
}

export interface Session extends SyncedFields {
  workoutId: string
  programId?: string
  workoutName: string
  status: 'in_progress' | 'finished'
  startedAt: number
  finishedAt?: number
  exercises: SessionExercise[]
}

/** The synced tables and the record each holds. */
export interface SyncedTables {
  profile: Profile
  exercises: Exercise
  workouts: Workout
  programs: Program
  sessions: Session
}

export type SyncedTableName = keyof SyncedTables

/** Local-only: a record changed on this device and not yet pushed. */
export interface OutboxEntry {
  table: SyncedTableName
  recordId: string
}

/** Local-only key/value settings (sync cursor, rest preset, flags). */
export interface MetaEntry {
  key: string
  value: unknown
}
