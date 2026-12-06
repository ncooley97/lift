import { describe, expect, it } from 'vitest'
import type { Session, SessionExercise } from '../data/types'
import { addSet, canRemoveSet, isAddedSet, removeSet, setNote, setSkipped } from './exerciseOps'
import { allDone, emptySetCount, finishSession, nextCell } from './ops'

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

describe('exercise ops', () => {
  it('adds an empty set at the end of a row', () => {
    const s = addSet(session(ex([{ reps: 5 }, {}]), ex([{}])), 0)
    expect(s.exercises[0].sets).toEqual([{ reps: 5 }, {}, {}])
    expect(s.exercises[1].sets).toEqual([{}])
  })

  it('knows added sets: beyond the target count', () => {
    const e = ex([{}, {}, {}])
    expect([0, 1, 2].map((i) => isAddedSet(e, i))).toEqual([false, false, true])
  })

  it('removes only an added, still-empty set', () => {
    let s = addSet(addSet(session(ex([{ reps: 5 }, {}])), 0), 0)
    expect(canRemoveSet(s, { exercise: 0, set: 1 })).toBe(false) // planned
    expect(removeSet(s, { exercise: 0, set: 1 })).toBe(s)
    s = { ...s, exercises: [{ ...s.exercises[0], sets: [{ reps: 5 }, {}, { reps: 3 }, {}] }] }
    expect(canRemoveSet(s, { exercise: 0, set: 2 })).toBe(false) // logged
    expect(canRemoveSet(s, { exercise: 0, set: 3 })).toBe(true)
    expect(removeSet(s, { exercise: 0, set: 3 }).exercises[0].sets).toEqual([{ reps: 5 }, {}, { reps: 3 }])
    expect(canRemoveSet(s, { exercise: 0, set: 9 })).toBe(false)
  })

  it('in a finished Session being edited, any empty set can be removed', () => {
    const done = finishSession(session(ex([{ reps: 5 }, {}])), 1)
    const s = addSet(done, 0)
    expect(s.exercises[0].sets).toEqual([{ reps: 5 }, {}])
    expect(canRemoveSet(s, { exercise: 0, set: 1 })).toBe(true)
    expect(removeSet(s, { exercise: 0, set: 1 }).exercises[0].sets).toEqual([{ reps: 5 }])
  })

  it('an added empty set keeps Finish plain and becomes the next set', () => {
    const s = addSet(session(ex([{ reps: 5 }, { reps: 5 }])), 0)
    expect(allDone(s)).toBe(false)
    expect(nextCell(s)).toEqual({ exercise: 0, set: 2 })
  })

  it('sets a trimmed note; empty clears it', () => {
    let s = setNote(session(ex([{}]), ex([{}])), 1, '  red band \n')
    expect(s.exercises.map((e) => e.note)).toEqual(['', 'red band'])
    s = setNote(s, 1, '   ')
    expect(s.exercises[1].note).toBe('')
  })

  it('a skipped exercise counts as done and is passed over for the next set', () => {
    let s = session(ex([{ reps: 5 }, {}]), ex([{}]))
    s = setSkipped(s, 0, true)
    expect(s.exercises[0].sets).toEqual([{ reps: 5 }, {}])
    expect(nextCell(s)).toEqual({ exercise: 1, set: 0 })
    expect(emptySetCount(s)).toBe(1)
    s = setSkipped(s, 1, true)
    expect(allDone(s)).toBe(true)
    expect(nextCell(s)).toBeUndefined()
    s = setSkipped(s, 0, false)
    expect(allDone(s)).toBe(false)
    expect(nextCell(s)).toEqual({ exercise: 0, set: 1 })
  })
})
