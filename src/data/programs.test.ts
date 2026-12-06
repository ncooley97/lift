import { describe, expect, it } from 'vitest'
import { db } from './db'
import { deleteRecord, getRecord, listRecords, saveRecord } from './records'
import {
  addNewWorkoutToProgram,
  addWorkoutToProgram,
  createProgram,
  deleteProgram,
  duplicateProgram,
  getProgramOverview,
  listProgramOverviews,
  moveLive,
  moveWorkoutInProgram,
  removeWorkoutFromProgram,
  renameProgram,
} from './programs'

async function workout(name: string) {
  return saveRecord('workouts', {
    name,
    plannedExercises: [{ id: `${name}-pe`, exerciseId: 'ex', sets: 3, min: 5, max: 8, unit: 'reps', perSide: false }],
  })
}

async function finished(workoutId: string, programId: string | undefined, finishedAt: number) {
  return saveRecord('sessions', {
    workoutId,
    programId,
    workoutName: workoutId,
    status: 'finished',
    startedAt: finishedAt - 1,
    finishedAt,
    exercises: [],
  })
}

describe('programs data', () => {
  it('creates and renames a program, refusing empty names', async () => {
    const p = await createProgram('  Crunch  ')
    expect(p).toMatchObject({ name: 'Crunch', workoutIds: [], deleted: false })
    await expect(createProgram('  ')).rejects.toThrow()
    await renameProgram(p.id, 'Crunch 4-day')
    expect((await getRecord('programs', p.id))?.name).toBe('Crunch 4-day')
    expect(await db.outbox.count()).toBeGreaterThan(0)
  })

  it('adds, removes and reorders workouts; a workout can be in several programs', async () => {
    const [a, b, c] = [await workout('D1'), await workout('D2'), await workout('D3')]
    const p = await createProgram('Crunch')
    const q = await createProgram('Home')
    for (const w of [a, b, c]) await addWorkoutToProgram(p.id, w.id)
    await addWorkoutToProgram(p.id, a.id)
    await addWorkoutToProgram(q.id, a.id)
    expect((await getRecord('programs', p.id))?.workoutIds).toEqual([a.id, b.id, c.id])
    expect((await getRecord('programs', q.id))?.workoutIds).toEqual([a.id])

    await moveWorkoutInProgram(p.id, 2, 0)
    expect((await getRecord('programs', p.id))?.workoutIds).toEqual([c.id, a.id, b.id])
    await removeWorkoutFromProgram(p.id, a.id)
    expect((await getRecord('programs', p.id))?.workoutIds).toEqual([c.id, b.id])
    expect(await getRecord('workouts', a.id)).toBeTruthy()
  })

  it('creates a new empty workout at the end of the rotation', async () => {
    const a = await workout('D1')
    const p = await createProgram('Crunch')
    await addWorkoutToProgram(p.id, a.id)
    const w = await addNewWorkoutToProgram(p.id, 'D2')
    expect(w).toMatchObject({ name: 'D2', plannedExercises: [] })
    expect((await getRecord('programs', p.id))?.workoutIds).toEqual([a.id, w.id])
  })

  it('duplicates a program with independent copies of its live workouts', async () => {
    const [a, b] = [await workout('D1'), await workout('D2')]
    const gone = await workout('Old')
    const p = await createProgram('Crunch')
    for (const w of [a, gone, b]) await addWorkoutToProgram(p.id, w.id)
    await deleteRecord('workouts', gone.id)

    const copy = await duplicateProgram(p.id)
    expect(copy.name).toBe('Crunch copy')
    expect(copy.workoutIds).toHaveLength(2)
    expect(copy.workoutIds).not.toContain(a.id)
    const copies = await Promise.all(copy.workoutIds.map((id) => getRecord('workouts', id)))
    expect(copies.map((w) => w?.name)).toEqual(['D1', 'D2'])
    expect(copies[0]?.plannedExercises[0]).toMatchObject({ exerciseId: 'ex', sets: 3, min: 5, max: 8 })
    expect(copies[0]?.plannedExercises[0].id).not.toBe('D1-pe')
    expect(await listRecords('workouts')).toHaveLength(4)
    expect((await getRecord('programs', p.id))?.workoutIds).toEqual([a.id, gone.id, b.id])
  })

  it('deletes a program as a tombstone and keeps its workouts', async () => {
    const a = await workout('D1')
    const p = await createProgram('Crunch')
    await addWorkoutToProgram(p.id, a.id)
    await deleteProgram(p.id)
    expect(await getRecord('programs', p.id)).toBeUndefined()
    expect((await db.programs.get(p.id))?.deleted).toBe(true)
    expect(await getRecord('workouts', a.id)).toBeTruthy()
    expect(await listProgramOverviews()).toEqual([])
  })

  it('overviews show live workouts, Next up and Last done', async () => {
    const [a, b, c] = [await workout('D1'), await workout('D2'), await workout('D3')]
    const p = await createProgram('Crunch')
    for (const w of [a, b, c]) await addWorkoutToProgram(p.id, w.id)
    await finished(a.id, p.id, 10)
    await finished(c.id, undefined, 20)
    await deleteRecord('workouts', b.id)
    const o = await getProgramOverview(p.id)
    expect(o?.workouts.map((w) => w.name)).toEqual(['D1', 'D3'])
    expect(o?.nextUp?.name).toBe('D3')
    expect(o?.lastDone?.workoutId).toBe(a.id)
    expect(await getProgramOverview('nope')).toBeUndefined()
  })
})

describe('moveLive', () => {
  const live = new Set(['a', 'b', 'c'])
  it('moves among live ids and keeps deleted ids in their slots', () => {
    expect(moveLive(['a', 'x', 'b', 'c'], live, 0, 2)).toEqual(['b', 'x', 'c', 'a'])
    expect(moveLive(['a', 'x', 'b', 'c'], live, 2, 1)).toEqual(['a', 'x', 'c', 'b'])
  })
  it('ignores out-of-range or no-op moves', () => {
    const ids = ['a', 'b']
    expect(moveLive(ids, live, 0, 0)).toBe(ids)
    expect(moveLive(ids, live, 0, 5)).toBe(ids)
    expect(moveLive(ids, live, -1, 0)).toBe(ids)
  })
})
