import { describe, expect, it } from 'vitest'
import { saveRecord } from './records'
import { getInProgressSession, startSession } from './sessions'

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
