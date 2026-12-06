import { describe, expect, it } from 'vitest'
import { db } from './db'
import { getRecord, saveRecord } from './records'
import { startSession } from './sessions'
import {
  addPlannedExercise,
  applyChange,
  createWorkout,
  deleteWorkout,
  duplicateWorkout,
  getWorkout,
  listWorkouts,
  movePlannedExercise,
  moveItem,
  removePlannedExercise,
  renameWorkout,
  swapExercise,
  updatePlannedExercise,
} from './workouts'
import type { PlannedExercise } from './types'

const plan: PlannedExercise = { id: 'p', exerciseId: 'e', sets: 3, min: 8, max: 12, unit: 'reps', perSide: false }

async function workoutWith(...exerciseIds: string[]) {
  const w = await createWorkout('D1 Crunch')
  for (const id of exerciseIds) await addPlannedExercise(w.id, id)
  return (await getWorkout(w.id))!
}

describe('workouts', () => {
  it('lists by name, D2 before D10, without deleted ones', async () => {
    for (const name of ['D10 Home', 'D2 Home', 'Arms']) await createWorkout(name)
    const gone = await createWorkout('Old')
    await deleteWorkout(gone.id)
    expect((await listWorkouts()).map((w) => w.name)).toEqual(['Arms', 'D2 Home', 'D10 Home'])
  })

  it('creates an empty workout and refuses a blank name', async () => {
    const w = await createWorkout('  Push 2 ')
    expect(w).toMatchObject({ name: 'Push 2', plannedExercises: [] })
    await expect(createWorkout('  ')).rejects.toThrow()
  })

  it('copies another workout with independent planned exercises', async () => {
    const source = await workoutWith('squat', 'press')
    const copy = await createWorkout('D1 Home', source.id)
    expect(copy.plannedExercises.map((p) => p.exerciseId)).toEqual(['squat', 'press'])
    expect(copy.plannedExercises[0].id).not.toBe(source.plannedExercises[0].id)
    await updatePlannedExercise(copy.id, copy.plannedExercises[0].id, { sets: 5 })
    expect((await getWorkout(source.id))!.plannedExercises[0].sets).toBe(3)
  })

  it('duplicates as "<name> copy"', async () => {
    const source = await workoutWith('squat')
    const dup = await duplicateWorkout(source.id)
    expect(dup.name).toBe('D1 Crunch copy')
    expect(dup.id).not.toBe(source.id)
    expect(dup.plannedExercises).toHaveLength(1)
  })

  it('renames', async () => {
    const w = await createWorkout('D1')
    await renameWorkout(w.id, 'D1 Crunch')
    expect((await getWorkout(w.id))!.name).toBe('D1 Crunch')
  })

  it('deletes as a tombstone and leaves past sessions alone', async () => {
    const w = await workoutWith('squat')
    const session = await startSession(w.id)
    await deleteWorkout(w.id)
    expect(await getWorkout(w.id)).toBeUndefined()
    expect(await db.workouts.get(w.id)).toMatchObject({ deleted: true })
    expect(await db.outbox.get(['workouts', w.id])).toBeTruthy()
    expect(await getRecord('sessions', session.id)).toMatchObject({ workoutName: 'D1 Crunch' })
  })

  it('adds an exercise at the end as 3 × 8–12 reps', async () => {
    const w = await workoutWith('squat', 'press')
    expect(w.plannedExercises[1]).toMatchObject({ exerciseId: 'press', sets: 3, min: 8, max: 12, unit: 'reps', perSide: false })
  })

  it('updates a planned exercise', async () => {
    const w = await workoutWith('plank')
    const id = w.plannedExercises[0].id
    await updatePlannedExercise(w.id, id, { unit: 'seconds', min: 45, perSide: true, setupCue: ' on knees ' })
    expect((await getWorkout(w.id))!.plannedExercises[0]).toMatchObject({
      unit: 'seconds',
      min: 45,
      max: 45,
      perSide: true,
      setupCue: 'on knees',
    })
  })

  it('swaps the exercise and keeps the target and cue', async () => {
    const w = await workoutWith('squat')
    const p = w.plannedExercises[0]
    await updatePlannedExercise(w.id, p.id, { sets: 4, min: 4, max: 6, setupCue: 'belt' })
    await swapExercise(w.id, p.id, 'front-squat')
    expect((await getWorkout(w.id))!.plannedExercises[0]).toMatchObject({
      id: p.id,
      exerciseId: 'front-squat',
      sets: 4,
      min: 4,
      max: 6,
      setupCue: 'belt',
    })
  })

  it('reorders and removes', async () => {
    const w = await workoutWith('a', 'b', 'c')
    const [a, , c] = w.plannedExercises
    await movePlannedExercise(w.id, c.id, 0)
    expect((await getWorkout(w.id))!.plannedExercises.map((p) => p.exerciseId)).toEqual(['c', 'a', 'b'])
    await removePlannedExercise(w.id, a.id)
    expect((await getWorkout(w.id))!.plannedExercises.map((p) => p.exerciseId)).toEqual(['c', 'b'])
  })

  it('refuses edits to a deleted workout', async () => {
    const w = await saveRecord('workouts', { name: 'X', plannedExercises: [plan] })
    await deleteWorkout(w.id)
    await expect(updatePlannedExercise(w.id, 'p', { sets: 4 })).rejects.toThrow()
  })
})

describe('applyChange', () => {
  it('pushes max up when min goes above it', () => {
    expect(applyChange(plan, { min: 15 })).toMatchObject({ min: 15, max: 15 })
  })

  it('keeps max from going below min', () => {
    expect(applyChange(plan, { max: 5 })).toMatchObject({ min: 8, max: 8 })
  })

  it('keeps at least one set and one rep', () => {
    expect(applyChange(plan, { sets: 0, min: 0, max: 0 })).toMatchObject({ sets: 1, min: 1, max: 1 })
  })

  it('drops an empty setup cue', () => {
    expect(applyChange({ ...plan, setupCue: 'belt' }, { setupCue: '  ' })).not.toHaveProperty('setupCue')
    expect(applyChange({ ...plan, setupCue: 'belt' }, { sets: 4 }).setupCue).toBe('belt')
  })
})

describe('moveItem', () => {
  it('moves forwards and backwards, clamped', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveItem(['a', 'b', 'c'], 1, 9)).toEqual(['a', 'c', 'b'])
  })
})
