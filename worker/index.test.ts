import { describe, expect, it } from 'vitest'
import { handleApi, type Env } from './index'

const env = {
  DB: {
    prepare: () => ({ first: async () => ({ ok: 1 }) }),
  },
} as unknown as Env

describe('worker', () => {
  it('answers /api/health', async () => {
    const res = await handleApi(new Request('https://lift.example/api/health'), env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, db: true })
  })

  it('404s unknown API routes as JSON', async () => {
    const res = await handleApi(new Request('https://lift.example/api/nope'), env)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not_found' })
  })
})
