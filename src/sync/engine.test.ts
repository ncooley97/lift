import { describe, expect, it } from 'vitest'
import { db } from '../data/db'
import { getMeta, setMeta } from '../data/meta'
import { deleteRecord, getRecord, saveRecord } from '../data/records'
import { applyPage, LAST_SYNCED_AT, runSync, SYNC_CURSOR, SYNC_EMAIL } from './engine'
import { fakeServer } from './fakeServer'

const nathan = 'nathan@example.com'
const exercise = (id: string, name: string, updatedAt: number, deleted = false) => ({
  id,
  name,
  updatedAt,
  deleted,
})

describe('runSync', () => {
  it('pushes the outbox, clears it, and remembers whose data this is', async () => {
    const server = fakeServer(nathan)
    const squat = await saveRecord('exercises', { name: 'Back Squat' })

    expect(await runSync(server.fetch, () => 1234)).toEqual({ state: 'synced' })

    expect(server.records()).toEqual([{ table: 'exercises', record: squat }])
    expect(await db.outbox.count()).toBe(0)
    expect(await getMeta(SYNC_EMAIL)).toBe(nathan)
    expect(await getMeta(LAST_SYNCED_AT)).toBe(1234)
  })

  it('keeps an edit made while the push was in flight queued for the next push', async () => {
    const server = fakeServer(nathan)
    const squat = await saveRecord('exercises', { name: 'Squat' })
    server.duringPush = async () => {
      server.duringPush = undefined
      await new Promise((r) => setTimeout(r, 2))
      await saveRecord('exercises', { ...squat, name: 'Back Squat' })
    }

    await runSync(server.fetch)
    expect(await db.outbox.count()).toBe(1)
    expect((await getRecord('exercises', squat.id))?.name).toBe('Back Squat')

    await runSync(server.fetch)
    expect(await db.outbox.count()).toBe(0)
    expect(server.records().map((r) => r.record.name)).toEqual(['Back Squat'])
  })

  it('pulls records without queuing them to push back, and stores the cursor', async () => {
    const server = fakeServer(nathan)
    server.put('profile', { id: 'profile', name: 'Nathan', updatedAt: 10, deleted: false })
    server.put('exercises', exercise('e1', 'Back Squat', 10))

    await runSync(server.fetch)

    expect((await getRecord('profile', 'profile'))?.name).toBe('Nathan')
    expect(await getRecord('exercises', 'e1')).toEqual(exercise('e1', 'Back Squat', 10))
    expect(await db.outbox.count()).toBe(0)
    expect(await getMeta(SYNC_CURSOR)).toBe(2)
  })

  it('pages through a long pull', async () => {
    const server = fakeServer(nathan)
    server.pullLimit = 2
    for (const id of ['a', 'b', 'c', 'd', 'e']) server.put('exercises', exercise(id, id, 1))

    await runSync(server.fetch)

    expect(await db.exercises.count()).toBe(5)
    expect(server.calls.filter((p) => p === '/api/sync/pull')).toHaveLength(3)
  })

  it('keeps a newer local edit still in the outbox over an older pulled one, then pushes it', async () => {
    const server = fakeServer(nathan)
    const local = await saveRecord('exercises', { id: 'e1', name: 'Mine, newer' })
    server.put('exercises', exercise('e1', 'Theirs, older', local.updatedAt - 1000))
    // Pull first, as if the other device's edit arrived before ours was pushed.
    await setMeta(SYNC_EMAIL, nathan)
    await applyPage({ records: [{ table: 'exercises', record: exercise('e1', 'Theirs, older', 1) }], cursor: 1, more: false })
    expect((await getRecord('exercises', 'e1'))?.name).toBe('Mine, newer')
    expect(await db.outbox.count()).toBe(1)

    await runSync(server.fetch)
    expect(server.records().map((r) => r.record.name)).toEqual(['Mine, newer'])
  })

  it('takes a newer pulled record over an older unpushed local edit', async () => {
    const local = await saveRecord('exercises', { id: 'e1', name: 'Mine, older' })
    await applyPage({
      records: [{ table: 'exercises', record: exercise('e1', 'Theirs, newer', local.updatedAt + 1000) }],
      cursor: 7,
      more: false,
    })
    expect((await getRecord('exercises', 'e1'))?.name).toBe('Theirs, newer')
    expect(await db.outbox.count()).toBe(0)
    expect(await getMeta(SYNC_CURSOR)).toBe(7)
  })

  it('syncs deletes as tombstones both ways', async () => {
    const server = fakeServer(nathan)
    const bench = await saveRecord('exercises', { name: 'Bench' })
    await runSync(server.fetch)
    await deleteRecord('exercises', bench.id)
    await runSync(server.fetch)
    expect(server.records()[0].record.deleted).toBe(true)

    server.put('exercises', exercise('e2', 'Row', 10))
    await runSync(server.fetch)
    server.put('exercises', exercise('e2', 'Row', 20, true))
    await runSync(server.fetch)
    expect(await getRecord('exercises', 'e2')).toBeUndefined()
    expect((await db.exercises.get('e2'))?.deleted).toBe(true)
  })

  it('skips tables a newer app version added', async () => {
    const server = fakeServer(nathan)
    server.put('bodyweights', { id: 'b1', updatedAt: 1, deleted: false })
    server.put('exercises', exercise('e1', 'Squat', 1))
    expect(await runSync(server.fetch)).toEqual({ state: 'synced' })
    expect(await db.exercises.count()).toBe(1)
  })

  it('pauses, sending nothing, when signed in as someone other than this device’s lifter', async () => {
    const server = fakeServer('wife@example.com')
    await setMeta(SYNC_EMAIL, nathan)
    await saveRecord('exercises', { name: 'Nathan’s squat' })
    server.put('exercises', exercise('w1', 'Her squat', 1))

    expect(await runSync(server.fetch)).toEqual({ state: 'paused', signedInAs: 'wife@example.com' })

    expect(server.records()).toEqual([{ table: 'exercises', record: exercise('w1', 'Her squat', 1) }])
    expect(await db.exercises.get('w1')).toBeUndefined()
    expect(await db.outbox.count()).toBe(1)
    expect(await getMeta(SYNC_EMAIL)).toBe(nathan)
  })

  it.each([
    ['signed-out', 'a 401', () => Response.json({ error: 'unauthorized' }, { status: 401 })],
    ['signed-out', 'Access’s login page', () => new Response('<html>Sign in</html>')],
    ['signed-out', 'a redirect', () => ({ ok: false, status: 0, type: 'opaqueredirect', json: () => Promise.reject(new Error()) }) as unknown as Response],
    ['error', 'a server error', () => Response.json({ error: 'boom' }, { status: 500 })],
  ])('is %s on %s, keeping the outbox', async (state, _, respond) => {
    const server = fakeServer(nathan)
    await setMeta(SYNC_EMAIL, nathan)
    await saveRecord('exercises', { name: 'Squat' })
    server.respondWith = respond
    expect(await runSync(server.fetch)).toEqual({ state })
    expect(await db.outbox.count()).toBe(1)
    expect(await getMeta(LAST_SYNCED_AT)).toBeUndefined()
  })

  it('is offline when the network fails', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    expect(await runSync(failing)).toEqual({ state: 'offline' })
    await setMeta(SYNC_EMAIL, nathan)
    expect(await runSync(failing)).toEqual({ state: 'offline' })
  })
})
