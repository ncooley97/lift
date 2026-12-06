import { describe, expect, it } from 'vitest'
import { db } from './db'
import { deleteRecord, getRecord, listRecords, saveRecord } from './records'

describe('records', () => {
  it('stamps sync fields and queues the record in the outbox', async () => {
    const saved = await saveRecord('exercises', { name: 'Back Squat' })

    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(saved.deleted).toBe(false)
    expect(saved.updatedAt).toBeGreaterThan(0)
    expect(await getRecord('exercises', saved.id)).toEqual(saved)
    expect(await db.outbox.toArray()).toEqual([{ table: 'exercises', recordId: saved.id }])
  })

  it('queues a record once however many times it is edited', async () => {
    const saved = await saveRecord('workouts', { name: 'D1 Crunch', plannedExercises: [] })
    await saveRecord('workouts', { ...saved, name: 'D1 Home' })

    expect((await getRecord('workouts', saved.id))?.name).toBe('D1 Home')
    expect(await db.outbox.count()).toBe(1)
  })

  it('soft-deletes so the tombstone can sync', async () => {
    const keep = await saveRecord('programs', { name: 'Crunch', workoutIds: [] })
    const gone = await saveRecord('programs', { name: 'Home', workoutIds: [] })
    await db.outbox.clear()

    await deleteRecord('programs', gone.id)

    expect(await listRecords('programs')).toEqual([keep])
    expect(await getRecord('programs', gone.id)).toBeUndefined()
    expect((await db.programs.get(gone.id))?.deleted).toBe(true)
    expect(await db.outbox.toArray()).toEqual([{ table: 'programs', recordId: gone.id }])
  })
})
