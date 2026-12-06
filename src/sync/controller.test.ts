import { afterEach, describe, expect, it } from 'vitest'
import { saveRecord } from '../data/records'
import { getSyncStatus, resetSyncForTests, startAutoSync, syncNow } from './controller'
import { fakeServer } from './fakeServer'

let stop: (() => void) | undefined
afterEach(() => stop?.())

const pushes = (server: ReturnType<typeof fakeServer>) => server.calls.filter((p) => p === '/api/sync/push').length
const pulls = (server: ReturnType<typeof fakeServer>) => server.calls.filter((p) => p === '/api/sync/pull').length

describe('sync controller', () => {
  it('runs one sync at a time, folding requests during a run into one more run', async () => {
    const server = fakeServer('nathan@example.com')
    resetSyncForTests(server.fetch)

    const first = syncNow()
    expect(getSyncStatus()).toEqual({ state: 'syncing' })
    const second = syncNow()
    const third = syncNow()
    expect(third).toBe(second)
    await Promise.all([first, second, third])

    expect(pulls(server)).toBe(2)
    expect(getSyncStatus()).toEqual({ state: 'synced' })
  })

  it('syncs on start, on online, on returning to the app, and once a few seconds after writes', async () => {
    const server = fakeServer('nathan@example.com')
    resetSyncForTests(server.fetch)
    stop = startAutoSync({ debounceMs: 30 })
    await expect.poll(() => pulls(server)).toBe(1)

    window.dispatchEvent(new Event('online'))
    await expect.poll(() => pulls(server)).toBe(2)

    document.dispatchEvent(new Event('visibilitychange'))
    await expect.poll(() => pulls(server)).toBe(3)

    await saveRecord('exercises', { name: 'Squat' })
    await saveRecord('exercises', { name: 'Bench' })
    expect(pushes(server)).toBe(0)
    await expect.poll(() => pushes(server)).toBe(1)
    await new Promise((r) => setTimeout(r, 60))
    expect(pushes(server)).toBe(1)
    expect(server.records()).toHaveLength(2)
  })
})
