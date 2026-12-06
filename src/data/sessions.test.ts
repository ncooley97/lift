import { describe, expect, it } from 'vitest'
import { saveRecord } from './records'
import { deleteRecord } from './records'
import type { Session, SessionExercise } from './types'
import {
  discardSession,
  getInProgressSession,
  getSession,
  lastTimeByExercise,
  lastTimeFor,
  saveSession,
  startSession,
} from './sessions'

async function workout() {
  const squat = await saveRecord('exercises', { name: 'Back Squat' })
  return saveRecord('workouts', {
    name: 'D1 Crunch',
    plannedExercises: [
      { id: 'pe1', exerciseId: squat.id, sets: 3, min: 4, max: 6, unit: 'reps', perSide: false, setupCue: 'pins at 5' },
    ],
  })
}

describe('startSession', () => {
  it('copies targets, cues and names, with one empty set per planned set', async () => {
    const w = await workout()
    const s = await startSession(w.id, 'prog')
    expect(s).toMatchObject({ workoutId: w.id, programId: 'prog', workoutName: 'D1 Crunch', status: 'in_progress' })
    expect(s.exercises[0]).toMatchObject({
      plannedExerciseId: 'pe1',
      exerciseName: 'Back Squat',
      target: { sets: 3, min: 4, max: 6, unit: 'reps', perSide: false },
      setupCue: 'pins at 5',
      skipped: false,
      note: '',
      sets: [{}, {}, {}],
    })
  })

  it('keeps one in-progress session per lifter', async () => {
    const w = await workout()
    const first = await startSession(w.id)
    const second = await startSession(w.id)
    expect(second.id).toBe(first.id)
    expect((await getInProgressSession())?.id).toBe(first.id)
  })
})

function entry(exerciseId: string, sets: SessionExercise['sets'], note = ''): SessionExercise {
  const target = { sets: sets.length, min: 4, max: 6, unit: 'reps' as const, perSide: false }
  return { plannedExerciseId: 'p', exerciseId, exerciseName: 'X', target, skipped: false, note, sets }
}

function session(id: string, at: { startedAt: number; finishedAt?: number }, exercises: SessionExercise[], deleted = false): Session {
  return {
    id,
    updatedAt: 0,
    deleted,
    workoutId: 'w',
    workoutName: 'W',
    status: at.finishedAt ? 'finished' : 'in_progress',
    ...at,
    exercises,
  }
}

describe('lastTimeFor', () => {
  const logged = (weight: number | undefined, reps: number) => ({ weight, reps, loggedAt: 1 })

  it('picks the most recent other session with a logged set of the exercise, any workout', () => {
    const sessions = [
      session('old', { startedAt: 1, finishedAt: 2 }, [entry('sq', [logged(100, 5)])]),
      session('new', { startedAt: 3, finishedAt: 9 }, [entry('sq', [logged(135, 5), {}], 'belt')]),
      session('mid', { startedAt: 5, finishedAt: 6 }, [entry('sq', [logged(120, 5)])]),
      session('now', { startedAt: 10 }, [entry('sq', [logged(200, 1)])]),
    ]
    const last = lastTimeFor(sessions, 'sq', 'now')
    expect(last?.sets).toEqual([logged(135, 5)])
    expect(last?.note).toBe('belt')
  })

  it('skips deleted sessions and sessions where the exercise has nothing logged', () => {
    const sessions = [
      session('a', { startedAt: 1, finishedAt: 2 }, [entry('sq', [logged(undefined, 12)])]),
      session('b', { startedAt: 3, finishedAt: 4 }, [entry('sq', [{}, {}])]),
      session('c', { startedAt: 5, finishedAt: 6 }, [entry('sq', [logged(300, 1)])], true),
      session('d', { startedAt: 7, finishedAt: 8 }, [entry('row', [logged(90, 8)])]),
    ]
    expect(lastTimeFor(sessions, 'sq', 'x')?.sets).toEqual([logged(undefined, 12)])
    expect(lastTimeFor(sessions, 'bench', 'x')).toBeUndefined()
  })

  it('orders by finishedAt, else startedAt', () => {
    const sessions = [
      session('finished', { startedAt: 1, finishedAt: 20 }, [entry('sq', [logged(1, 1)])]),
      session('open', { startedAt: 10 }, [entry('sq', [logged(2, 2)])]),
    ]
    expect(lastTimeFor(sessions, 'sq', 'x')?.sets[0].weight).toBe(1)
  })
})

describe('session data', () => {
  it('saves, reads back and discards with a tombstone', async () => {
    const w = await workout()
    const s = await startSession(w.id)
    await saveSession({ ...s, workoutName: 'Changed' })
    expect((await getSession(s.id))?.workoutName).toBe('Changed')
    await discardSession(s.id)
    expect(await getSession(s.id)).toBeUndefined()
    expect(await getInProgressSession()).toBeUndefined()
  })

  it('finds last time for each exercise of a session from the store', async () => {
    const w = await workout()
    const first = await startSession(w.id)
    const sq = first.exercises[0].exerciseId
    await saveSession({ ...first, status: 'finished', finishedAt: Date.now(), exercises: [entry(sq, [{ weight: 135, reps: 5 }])] })
    const second = await startSession(w.id)
    expect(second.id).not.toBe(first.id)
    expect((await lastTimeByExercise(second)).get(sq)?.sets).toEqual([{ weight: 135, reps: 5 }])
    await deleteRecord('sessions', first.id)
    expect((await lastTimeByExercise(second)).size).toBe(0)
  })
})
