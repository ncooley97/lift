import { describe, expect, it, vi } from 'vitest'
import { getMeta, requestPersistentStorage, setMeta } from './meta'

describe('meta', () => {
  it('stores local-only values', async () => {
    await setMeta('restPresetSeconds', 90)
    expect(await getMeta('restPresetSeconds')).toBe(90)
  })

  it('asks for persistent storage until it is granted', async () => {
    const persist = vi.fn().mockResolvedValue(true)

    expect(await requestPersistentStorage({ persist, persisted: async () => false })).toBe(true)
    expect(await requestPersistentStorage({ persist, persisted: async () => true })).toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
  })
})
