import { describe, expect, it } from 'vitest'
import { lastDoneSession, nextUpWorkoutId } from './nextUp'
import type { Program, Session } from '../data/types'

const program: Program = { id: 'p', name: 'Crunch', workoutIds: ['d1', 'd2', 'd3'], updatedAt: 0, deleted: false }
const live = new Set(['d1', 'd2', 'd3'])

function session(workoutId: string, finishedAt: number, extra: Partial<Session> = {}): Session {
  return {
    id: `${workoutId}-${finishedAt}`,
    workoutId,
    programId: 'p',
    workoutName: workoutId,
    status: 'finished',
    startedAt: finishedAt - 1,
    finishedAt,
    exercises: [],
    updatedAt: finishedAt,
    deleted: false,
    ...extra,
  }
}

describe('nextUpWorkoutId', () => {
  it('is the first workout before any session', () => {
    expect(nextUpWorkoutId(program, [], live)).toBe('d1')
  })

  it('is the workout after the most recently finished one, wrapping round', () => {
    expect(nextUpWorkoutId(program, [session('d1', 1), session('d2', 2)], live)).toBe('d3')
    expect(nextUpWorkoutId(program, [session('d3', 5), session('d2', 2)], live)).toBe('d1')
  })

  it('ignores sessions from outside the program, in progress or deleted', () => {
    const sessions = [
      session('d1', 1),
      session('d2', 9, { programId: undefined }),
      session('d2', 10, { status: 'in_progress', finishedAt: undefined }),
      session('d2', 11, { deleted: true }),
    ]
    expect(nextUpWorkoutId(program, sessions, live)).toBe('d2')
  })

  it('skips removed or deleted workouts', () => {
    expect(nextUpWorkoutId(program, [session('d1', 1)], new Set(['d1', 'd3']))).toBe('d3')
    expect(nextUpWorkoutId(program, [session('gone', 1)], live)).toBe('d1')
    expect(nextUpWorkoutId({ ...program, workoutIds: [] }, [], live)).toBeUndefined()
  })

  it('steps past a deleted last-done workout, wrapping when everything after it is gone', () => {
    expect(nextUpWorkoutId(program, [session('d2', 1)], new Set(['d1', 'd3']))).toBe('d3')
    expect(nextUpWorkoutId(program, [session('d2', 1)], new Set(['d1']))).toBe('d1')
  })

  it('follows the rotation order after a reorder', () => {
    const reordered = { ...program, workoutIds: ['d3', 'd1', 'd2'] }
    expect(nextUpWorkoutId(reordered, [session('d3', 1)], live)).toBe('d1')
    expect(nextUpWorkoutId(reordered, [session('d2', 1)], live)).toBe('d3')
  })

  it('finds the last done session', () => {
    expect(lastDoneSession(program, [session('d1', 1), session('d3', 3)])?.workoutId).toBe('d3')
  })
})
