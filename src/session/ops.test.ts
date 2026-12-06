import { describe, expect, it } from 'vitest'
import type { Session, SessionExercise } from '../data/types'
import {
  allDone,
  belowTarget,
  clearSet,
  emptySetCount,
  finishSession,
  formatElapsed,
  formatMinutes,
  lastTimeSet,
  logSet,
  nextCell,
  prefill,
} from './ops'

const target = { sets: 2, min: 4, max: 6, unit: 'reps' as const, perSide: false }

function ex(sets: SessionExercise['sets'], skipped = false): SessionExercise {
  return { plannedExerciseId: 'p', exerciseId: 'e', exerciseName: 'Squat', target, skipped, note: '', sets }
}

function session(...exercises: SessionExercise[]): Session {
  return {
    id: 's', updatedAt: 0, deleted: false, workoutId: 'w', workoutName: 'D1',
    status: 'in_progress', startedAt: 0, exercises,
  }
}

describe('session ops', () => {
  it('logs a set with loggedAt, keeping the first loggedAt on an edit', () => {
    let s = session(ex([{}, {}]))
    s = logSet(s, { exercise: 0, set: 1 }, { weight: 135, reps: 5 }, 100)
    expect(s.exercises[0].sets).toEqual([{}, { weight: 135, reps: 5, loggedAt: 100 }])
    s = logSet(s, { exercise: 0, set: 1 }, { reps: 6 }, 200)
    expect(s.exercises[0].sets[1]).toEqual({ reps: 6, loggedAt: 100 })
    expect(() => logSet(s, { exercise: 0, set: 0 }, { weight: 5 }, 1)).toThrow()
  })

  it('clears a set', () => {
    const s = clearSet(session(ex([{ reps: 5, loggedAt: 1 }])), { exercise: 0, set: 0 })
    expect(s.exercises[0].sets).toEqual([{}])
  })

  it('finds the next set, skipping skipped exercises', () => {
    const s = session(ex([{ reps: 5 }, { reps: 5 }]), ex([{}, {}], true), ex([{ reps: 5 }, {}]))
    expect(nextCell(s)).toEqual({ exercise: 2, set: 1 })
    expect(nextCell(session(ex([{ reps: 1 }])))).toBeUndefined()
  })

  it('is all done once every set is logged or its exercise skipped', () => {
    const s = session(ex([{ reps: 5 }, {}]), ex([{}], true))
    expect(emptySetCount(s)).toBe(1)
    expect(allDone(s)).toBe(false)
    expect(allDone(logSet(s, { exercise: 0, set: 1 }, { reps: 5 }, 1))).toBe(true)
  })

  it('finishes by leaving empty sets out, keeping an earlier finishedAt', () => {
    const done = finishSession(session(ex([{ reps: 5 }, {}]), ex([{}], true)), 50)
    expect(done.status).toBe('finished')
    expect(done.finishedAt).toBe(50)
    expect(done.exercises.map((e) => e.sets)).toEqual([[{ reps: 5 }], []])
    expect(finishSession(done, 99).finishedAt).toBe(50)
  })

  it('flags reps below the target minimum', () => {
    expect(belowTarget({ reps: 3 }, target)).toBe(true)
    expect(belowTarget({ reps: 4 }, target)).toBe(false)
    expect(belowTarget({}, target)).toBe(false)
  })

  it('shows last time set i, or its last set if it had fewer', () => {
    const last = [{ weight: 100, reps: 5 }, { weight: 110, reps: 4 }]
    expect(lastTimeSet(last, 0)).toBe(last[0])
    expect(lastTimeSet(last, 3)).toBe(last[1])
    expect(lastTimeSet([], 0)).toBeUndefined()
    expect(lastTimeSet(undefined, 0)).toBeUndefined()
  })

  it('prefills from the set, else the previous logged set, else last time', () => {
    const last = [{ weight: 100, reps: 5 }]
    const e = ex([{ weight: 135, reps: 6 }, {}, {}])
    expect(prefill(e, 0, last)).toEqual({ weight: 135, reps: 6 })
    expect(prefill(e, 2, last)).toEqual({ weight: 135, reps: 6 })
    expect(prefill(ex([{}, {}]), 1, last)).toEqual({ weight: 100, reps: 5 })
    expect(prefill(ex([{}]), 0, undefined)).toEqual({})
    expect(prefill(ex([{ reps: 12 }, {}]), 1, last)).toEqual({ weight: undefined, reps: 12 })
  })

  it('formats elapsed time', () => {
    expect(formatElapsed(65_000)).toBe('1:05')
    expect(formatElapsed(3_729_000)).toBe('1:02:09')
    expect(formatMinutes(12 * 60_000 + 5000)).toBe('12 min')
    expect(formatMinutes(65 * 60_000)).toBe('1 h 5 min')
  })
})
