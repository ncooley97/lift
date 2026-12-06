import { describe, expect, it } from 'vitest'
import { db } from './db'
import {
  addExercise,
  deleteExercise,
  exerciseUsage,
  listExercises,
  mergeExercises,
  renameExercise,
} from './exercises'
import { getRecord, saveRecord } from './records'
import type { Exercise, PlannedExercise, Session } from './types'

function planned(exercise: Exercise): PlannedExercise {
  return { id: crypto.randomUUID(), exerciseId: exercise.id, sets: 3, min: 8, max: 10, unit: 'reps', perSide: false }
}

async function created(name: string): Promise<Exercise> {
  const result = await addExercise(name, { anyway: true })
  if (result.kind !== 'created') throw new Error(`${name} was not created`)
  return result.exercise
}

function sessionWith(exercise: Exercise): Omit<Session, 'id' | 'updatedAt' | 'deleted'> {
  return {
    workoutId: 'w',
    workoutName: 'D2 Crunch',
    status: 'finished',
    startedAt: 1,
    exercises: [
      {
        plannedExerciseId: 'p',
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        target: { sets: 3, min: 8, max: 10, unit: 'reps', perSide: false },
        skipped: false,
        note: '',
        sets: [{ weight: 40, reps: 9 }],
      },
    ],
  }
}

describe('adding an exercise', () => {
  it('creates a new name', async () => {
    const result = await addExercise('  Back Squat ')
    expect(result).toMatchObject({ kind: 'created', exercise: { name: 'Back Squat' } })
    expect(await listExercises()).toHaveLength(1)
  })

  it('returns the existing exercise for the same name', async () => {
    const squat = await created('Back Squat')
    expect(await addExercise('back squats')).toEqual({ kind: 'existing', exercise: squat })
    expect(await listExercises()).toHaveLength(1)
  })

  it('warns about a near match, then creates it on the second tap', async () => {
    const press = await created('Seated DB Shoulder Press')
    expect(await addExercise('Seated DB shoulder raise')).toEqual({ kind: 'near', exercise: press })
    expect(await listExercises()).toHaveLength(1)
    expect(await addExercise('Seated DB shoulder raise', { anyway: true })).toMatchObject({ kind: 'created' })
    expect(await listExercises()).toHaveLength(2)
  })

  it('still opens the existing one on a second tap', async () => {
    const squat = await created('Back Squat')
    expect(await addExercise('BACK SQUAT', { anyway: true })).toEqual({ kind: 'existing', exercise: squat })
  })
})

describe('renaming', () => {
  it('renames', async () => {
    const curl = await created('Incline DB Curl (bench ~45 deg)')
    const result = await renameExercise(curl.id, 'Incline DB Curl')
    expect(result).toMatchObject({ ok: true, exercise: { name: 'Incline DB Curl' } })
  })

  it('is refused when it would equal another name', async () => {
    const row = await created('Barbell Row')
    const other = await created('Pendlay Row')
    expect(await renameExercise(other.id, 'BB rows')).toEqual({ ok: false, conflict: row })
    expect((await getRecord('exercises', other.id))?.name).toBe('Pendlay Row')
  })

  it('lets an exercise change only its own spelling', async () => {
    const curl = await created('incline db curl')
    expect(await renameExercise(curl.id, 'Incline DB Curl')).toMatchObject({ ok: true })
  })
})

describe('usage and delete', () => {
  it('lists the workouts that use each exercise', async () => {
    const squat = await created('Back Squat')
    await created('Front Squat')
    await saveRecord('workouts', { name: 'D1 Home', plannedExercises: [planned(squat), planned(squat)] })
    await saveRecord('workouts', { name: 'D1 Crunch', plannedExercises: [planned(squat)] })

    const usage = await exerciseUsage()
    expect(usage.get(squat.id)?.workouts.map((w) => w.name)).toEqual(['D1 Crunch', 'D1 Home'])
    expect(usage.size).toBe(1)
  })

  it('deletes an unused exercise as a tombstone', async () => {
    const lunge = await created('Reverse Lunge')
    await deleteExercise(lunge.id)
    expect(await listExercises()).toEqual([])
    expect((await db.exercises.get(lunge.id))?.deleted).toBe(true)
  })

  it('refuses to delete one a workout uses', async () => {
    const squat = await created('Back Squat')
    await saveRecord('workouts', { name: 'D1 Home', plannedExercises: [planned(squat)] })
    await expect(deleteExercise(squat.id)).rejects.toThrow('still used')
    expect(await listExercises()).toHaveLength(1)
  })

  it('refuses to delete one a session logged', async () => {
    const squat = await created('Back Squat')
    await saveRecord('sessions', sessionWith(squat))
    await expect(deleteExercise(squat.id)).rejects.toThrow('still used')
  })

  it('ignores deleted workouts', async () => {
    const squat = await created('Back Squat')
    const w = await saveRecord('workouts', { name: 'Old', plannedExercises: [planned(squat)] })
    await db.workouts.update(w.id, { deleted: true })
    await deleteExercise(squat.id)
    expect(await listExercises()).toEqual([])
  })
})

describe('merging', () => {
  it('moves every planned exercise and session to the kept exercise', async () => {
    const keep = await created('Single-Arm Cable Lateral Raise')
    // The guard never adds a same-name twin; one arrives when two phones each add it.
    const drop = await saveRecord('exercises', { name: 'Cable Lateral Raise (single arm)' })
    const other = await created('Face Pull')
    const w = await saveRecord('workouts', {
      name: 'D2 Crunch',
      plannedExercises: [planned(drop), planned(other)],
    })
    const s = await saveRecord('sessions', sessionWith(drop))
    await db.outbox.clear()

    await mergeExercises(drop.id, keep.id)

    expect((await listExercises()).map((e) => e.name)).toEqual(['Face Pull', 'Single-Arm Cable Lateral Raise'])
    const workout = await getRecord('workouts', w.id)
    expect(workout?.plannedExercises.map((p) => p.exerciseId)).toEqual([keep.id, other.id])
    const session = await getRecord('sessions', s.id)
    expect(session?.exercises[0]).toMatchObject({ exerciseId: keep.id, exerciseName: keep.name, sets: [{ weight: 40, reps: 9 }] })
    expect((await exerciseUsage()).get(keep.id)).toMatchObject({ sessions: 1 })
    const queued = (await db.outbox.toArray()).map((o) => o.table).sort()
    expect(queued).toEqual(['exercises', 'sessions', 'workouts'])
  })
})
