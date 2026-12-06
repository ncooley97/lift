import { Dexie, type EntityTable } from 'dexie'
import type {
  Exercise,
  MetaEntry,
  OutboxEntry,
  Profile,
  Program,
  Session,
  Workout,
} from './types'

/**
 * The on-device store. Only modules in src/data use it; screens go through
 * the functions exported from src/data/index.ts.
 *
 * Schema changes add a new db.version(n) with an upgrade that keeps an
 * in-progress Session readable (ADR 0003). Never edit version 1 in place.
 */
export class LiftDb extends Dexie {
  profile!: EntityTable<Profile, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  workouts!: EntityTable<Workout, 'id'>
  programs!: EntityTable<Program, 'id'>
  sessions!: EntityTable<Session, 'id'>
  meta!: EntityTable<MetaEntry, 'key'>
  outbox!: Dexie.Table<OutboxEntry, [string, string]>

  constructor(name = 'lift') {
    super(name)
    this.version(1).stores({
      profile: 'id, updatedAt',
      exercises: 'id, updatedAt',
      workouts: 'id, updatedAt',
      programs: 'id, updatedAt',
      sessions: 'id, updatedAt, status, workoutId, programId',
      meta: 'key',
      outbox: '[table+recordId]',
    })
  }
}

export const db = new LiftDb()
