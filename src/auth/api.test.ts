import { describe, expect, it, vi } from 'vitest'
import { checkSignIn } from './api'

const respond = (res: Response | Error) =>
  vi.fn(async () => {
    if (res instanceof Error) throw res
    return res
  }) as unknown as typeof fetch

describe('checkSignIn', () => {
  it('is signed in when /api/me returns an email', async () => {
    const fetchFn = respond(Response.json({ email: 'lifter@example.com' }))
    expect(await checkSignIn(fetchFn)).toEqual({ state: 'signed-in', email: 'lifter@example.com' })
    expect(fetchFn).toHaveBeenCalledWith('/api/me', expect.objectContaining({ redirect: 'manual' }))
  })

  it('is signed out when Access redirects to its login', async () => {
    const redirect = { ok: false, status: 0, type: 'opaqueredirect' } as Response
    expect(await checkSignIn(respond(redirect))).toEqual({ state: 'signed-out' })
  })

  it('is signed out when the Worker rejects the token', async () => {
    expect(await checkSignIn(respond(Response.json({ error: 'unauthorized' }, { status: 401 })))).toEqual({
      state: 'signed-out',
    })
  })

  it('is signed out when Access serves its login page instead of JSON', async () => {
    expect(await checkSignIn(respond(new Response('<html>Sign in</html>')))).toEqual({ state: 'signed-out' })
  })

  it('is offline when the request fails', async () => {
    expect(await checkSignIn(respond(new TypeError('Failed to fetch')))).toEqual({ state: 'offline' })
  })
})
