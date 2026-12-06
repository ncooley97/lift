import { describe, expect, it } from 'vitest'
import { db } from './db'
import { saveRecord, listRecords } from './records'
import { deleteSession, lastTimeFor, listFinishedSessions, saveSession, startSession } from './sessions'
import { nextUpWorkoutId } from '../programs/nextUp'
import type { Session } from './types'

async function setup() {
  const squat = await saveRecord('exercises', { name: 'Back Squat' })
  const plan = (id: string) => ({ id, exerciseId: squat.id, sets: 1, min: 5, max: 5, unit: 'reps' as const, perSide: false })
  const d1 = await saveRecord('workouts', { name: 'D1', plannedExercises: [plan('a')] })
  const d2 = await saveRecord('workouts', { name: 'D2', plannedExercises: [plan('b')] })
  const d3 = await saveRecord('workouts', { name: 'D3', plannedExercises: [plan('c')] })
  const program = await saveRecord('programs', { name: 'Crunch', workoutIds: [d1.id, d2.id, d3.id] })
  return { squat, d1, d2, d3, program }
}

/** Start and finish a Session of a workout at `finishedAt`, logging `weight × 5`. */
async function finish(workoutId: string, finishedAt: number, weight: number, programId?: string): Promise<Session> {
  const s = await startSession(workoutId, programId)
  return saveSession({
    ...s,
    status: 'finished',
    startedAt: finishedAt - 1000,
    finishedAt,
    exercises: s.exercises.map((e) => ({ ...e, sets: [{ weight, reps: 5 }] })),
  })
}

describe('listFinishedSessions', () => {
  it('lists finished, non-deleted sessions newest first by finishedAt', async () => {
    const { d1, d2, d3 } = await setup()
    const a = await finish(d1.id, 1000, 100)
    const c = await finish(d3.id, 3000, 120)
    const b = await finish(d2.id, 2000, 110)
    const gone = await finish(d1.id, 4000, 130)
    await deleteSession(gone.id)
    await startSession(d2.id) // in progress: not in History
    expect((await listFinishedSessions()).map((s) => s.id)).toEqual([c.id, b.id, a.id])
  })

  it('is empty with no finished sessions', async () => {
    expect(await listFinishedSessions()).toEqual([])
  })
})

describe('deleteSession', () => {
  it('tombstones the session and queues it for sync', async () => {
    const { d1 } = await setup()
    const s = await finish(d1.id, 1000, 100)
    await db.outbox.clear()
    await deleteSession(s.id)
    expect(await db.sessions.get(s.id)).toMatchObject({ deleted: true })
    expect(await db.outbox.toArray()).toEqual([{ table: 'sessions', recordId: s.id }])
  })

  it('recomputes Next up: the deleted session no longer counts', async () => {
    const { d1, d2, d3, program } = await setup()
    await finish(d1.id, 1000, 100, program.id)
    const latest = await finish(d2.id, 2000, 110, program.id)
    const live = new Set([d1.id, d2.id, d3.id])
    expect(nextUpWorkoutId(program, await db.sessions.toArray(), live)).toBe(d3.id)
    await deleteSession(latest.id)
    // Tombstones stay in the table; Next up must still skip them.
    expect(nextUpWorkoutId(program, await db.sessions.toArray(), live)).toBe(d2.id)
    expect(nextUpWorkoutId(program, await listRecords('sessions'), live)).toBe(d2.id)
  })

  it('recomputes last time: the deleted session no longer counts', async () => {
    const { squat, d1, d2 } = await setup()
    await finish(d1.id, 1000, 100)
    const latest = await finish(d2.id, 2000, 110)
    expect(lastTimeFor(await db.sessions.toArray(), squat.id, 'other')?.sets).toEqual([{ weight: 110, reps: 5 }])
    await deleteSession(latest.id)
    expect(lastTimeFor(await db.sessions.toArray(), squat.id, 'other')?.sets).toEqual([{ weight: 100, reps: 5 }])
    expect(lastTimeFor(await listRecords('sessions'), squat.id, 'other')?.sets).toEqual([{ weight: 100, reps: 5 }])
  })
})
