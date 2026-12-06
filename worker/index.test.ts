import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { handleApi, TEST_LIFTER_EMAIL, type Env } from './index'
import { verifyAccessJwt, type AccessConfig, type KeySource } from './access'
import { LIFTER_HEADER, MAX_PUSH, type PullResponse, type WireRecord } from './protocol'
import { pull } from './sync'
import { createSqliteD1 } from './testing/sqliteD1'

const config: AccessConfig = { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' }

const env = {
  DB: undefined as unknown as D1Database,
  ACCESS_TEAM_DOMAIN: config.teamDomain,
  ACCESS_AUD: config.aud,
  ACCESS_TEST_TOKEN_ID: 'test-token.access',
} as unknown as Env

const ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const
let signingKey: CryptoKey
let otherKey: CryptoKey
let keys: KeySource

async function rsaPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(
    { ...ALG, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['sign', 'verify'],
  ) as Promise<CryptoKeyPair>
}

beforeEach(async () => {
  env.DB = await createSqliteD1()
})

beforeAll(async () => {
  const pair = await rsaPair()
  signingKey = pair.privateKey
  otherKey = (await rsaPair()).privateKey
  const jwk = { ...((await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey), kid: 'key-1' }
  keys = async () => [jwk]
})

function b64url(bytes: Uint8Array | string): string {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const now = Math.floor(Date.now() / 1000)

async function sign(claims: Record<string, unknown> = {}, opts: { key?: CryptoKey; kid?: string } = {}) {
  const header = b64url(JSON.stringify({ alg: 'RS256', kid: opts.kid ?? 'key-1', typ: 'JWT' }))
  const payload = b64url(
    JSON.stringify({
      aud: [config.aud],
      iss: `https://${config.teamDomain}`,
      email: 'Lifter@Example.com',
      iat: now,
      nbf: now,
      exp: now + 3600,
      ...claims,
    }),
  )
  const sig = await crypto.subtle.sign(ALG, opts.key ?? signingKey, new TextEncoder().encode(`${header}.${payload}`))
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`
}

function req(path: string, token?: string) {
  const headers = token ? { 'Cf-Access-Jwt-Assertion': token } : undefined
  return new Request(`https://lift.example${path}`, { headers })
}

describe('verifyAccessJwt', () => {
  it('accepts a valid token and returns the lowercased email', async () => {
    expect(await verifyAccessJwt(await sign(), config, keys)).toEqual({ email: 'lifter@example.com' })
  })

  it('accepts a string aud', async () => {
    expect(await verifyAccessJwt(await sign({ aud: config.aud }), config, keys)).not.toBeNull()
  })

  it.each([
    ['missing', async () => null],
    ['garbage', async () => 'not.a.jwt'],
    ['two parts', async () => 'abc.def'],
    ['signed by another key', async () => sign({}, { key: otherKey })],
    ['unknown key id', async () => sign({}, { kid: 'key-2' })],
    ['wrong AUD', async () => sign({ aud: ['someone-else'] })],
    ['wrong issuer', async () => sign({ iss: 'https://evil.cloudflareaccess.com' })],
    ['expired', async () => sign({ exp: now - 3600 })],
    ['not yet valid', async () => sign({ nbf: now + 3600 })],
    ['neither email nor service token', async () => sign({ email: undefined })],
  ])('rejects a token that is %s', async (_, make) => {
    expect(await verifyAccessJwt(await make(), config, keys)).toBeNull()
  })

  it('returns the Client ID of a service token', async () => {
    expect(await verifyAccessJwt(await sign({ email: undefined, common_name: 'abc.access' }), config, keys)).toEqual({
      serviceToken: 'abc.access',
    })
  })

  it('rejects a token whose payload was edited after signing', async () => {
    const [h, , s] = (await sign()).split('.')
    const forged = `${h}.${b64url(JSON.stringify({ aud: [config.aud], iss: `https://${config.teamDomain}`, email: 'other@example.com', exp: now + 3600 }))}.${s}`
    expect(await verifyAccessJwt(forged, config, keys)).toBeNull()
  })
})

describe('worker', () => {
  it('rejects /api requests without a valid Access token', async () => {
    for (const path of ['/api/me', '/api/health', '/api/auth/login', '/api/nope']) {
      const res = await handleApi(req(path), env, keys)
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: 'unauthorized' })
    }
  })

  it('returns the caller email from /api/me', async () => {
    const res = await handleApi(req('/api/me', await sign()), env, keys)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ email: 'lifter@example.com' })
  })

  it('treats the test service token as the test lifter', async () => {
    const token = await sign({ email: undefined, common_name: 'test-token.access' })
    const res = await handleApi(req('/api/me', token), env, keys)
    expect(await res.json()).toEqual({ email: TEST_LIFTER_EMAIL })
  })

  it('rejects any other service token', async () => {
    const token = await sign({ email: undefined, common_name: 'other.access' })
    expect((await handleApi(req('/api/me', token), env, keys)).status).toBe(401)
  })

  it('rejects service tokens when no test token is configured', async () => {
    const token = await sign({ email: undefined, common_name: 'test-token.access' })
    const noTestToken = { ...env, ACCESS_TEST_TOKEN_ID: undefined }
    expect((await handleApi(req('/api/me', token), noTestToken, keys)).status).toBe(401)
  })

  it('redirects /api/auth/login to the app', async () => {
    const res = await handleApi(req('/api/auth/login', await sign()), env, keys)
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('https://lift.example/')
  })

  it('answers /api/health', async () => {
    const res = await handleApi(req('/api/health', await sign()), env, keys)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, db: true })
  })

  it('404s unknown API routes as JSON', async () => {
    const res = await handleApi(req('/api/nope', await sign()), env, keys)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not_found' })
  })
})

describe('sync', () => {
  const nathan = 'nathan@example.com'
  const wife = 'wife@example.com'

  async function call(email: string, path: string, init: RequestInit = {}, lifter: string | null = email) {
    const headers = new Headers(init.headers)
    headers.set('Cf-Access-Jwt-Assertion', await sign({ email }))
    if (lifter) headers.set(LIFTER_HEADER, lifter)
    return handleApi(new Request(`https://lift.example${path}`, { ...init, headers }), env, keys)
  }

  async function pushAs(email: string, records: { table: string; record: unknown }[]) {
    return call(email, '/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records }),
    })
  }

  async function pullAs(email: string, since = 0): Promise<PullResponse> {
    const res = await call(email, `/api/sync/pull?since=${since}`)
    expect(res.status).toBe(200)
    return res.json()
  }

  const exercise = (id: string, name: string, updatedAt: number, extra: Partial<WireRecord> = {}) => ({
    table: 'exercises',
    record: { id, name, updatedAt, deleted: false, ...extra },
  })

  it('pushes and pulls a lifter’s own records, unknown fields included', async () => {
    const res = await pushAs(nathan, [
      exercise('e1', 'Back Squat', 100, { addedInVersion2: { cue: 'low bar' } }),
      { table: 'profile', record: { id: 'profile', name: 'Nathan', updatedAt: 100, deleted: false } },
    ])
    expect(res.status).toBe(200)
    const page = await pullAs(nathan)
    expect(page).toEqual({
      records: [
        exercise('e1', 'Back Squat', 100, { addedInVersion2: { cue: 'low bar' } }),
        { table: 'profile', record: { id: 'profile', name: 'Nathan', updatedAt: 100, deleted: false } },
      ],
      cursor: 2,
      more: false,
    })
    expect((await pullAs(nathan, 2)).records).toEqual([])
  })

  it('never lets two emails’ data cross, in push or pull', async () => {
    // Same table and id for both lifters: still two separate records.
    await pushAs(nathan, [exercise('same-id', 'Nathan’s squat', 100)])
    await pushAs(wife, [exercise('same-id', 'Her squat', 50), exercise('w2', 'Hip Thrust', 50)])

    expect((await pullAs(nathan)).records.map((r) => r.record.name)).toEqual(['Nathan’s squat'])
    expect((await pullAs(wife)).records.map((r) => r.record.name)).toEqual(['Her squat', 'Hip Thrust'])
    expect((await pull(env.DB, 'nobody@example.com', 0)).records).toEqual([])
  })

  it('refuses a device whose data belongs to another lifter', async () => {
    await pushAs(nathan, [exercise('e1', 'Back Squat', 100)])
    const push = await call(wife, '/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: [exercise('e1', 'Hijack', 999)] }),
    }, nathan)
    expect(push.status).toBe(409)
    expect(await push.json()).toEqual({ error: 'wrong_lifter', email: wife })

    const pullRes = await call(wife, '/api/sync/pull?since=0', {}, nathan)
    expect(pullRes.status).toBe(409)
    expect((await pullAs(nathan)).records.map((r) => r.record.name)).toEqual(['Back Squat'])
    expect((await call(nathan, '/api/sync/pull', {}, null)).status).toBe(400)
  })

  it('keeps the newest write per record (last-write-wins) and moves it up the cursor', async () => {
    await pushAs(nathan, [exercise('e1', 'Squat', 100), exercise('e2', 'Bench', 100)])
    await pushAs(nathan, [exercise('e1', 'Older edit', 50)])
    await pushAs(nathan, [exercise('e1', 'Same time edit', 100)])
    let page = await pullAs(nathan)
    expect(page.records.map((r) => r.record.name)).toEqual(['Squat', 'Bench'])

    await pushAs(nathan, [exercise('e1', 'Back Squat', 200)])
    page = await pullAs(nathan, page.cursor)
    expect(page.records.map((r) => r.record.name)).toEqual(['Back Squat'])
    expect((await pullAs(nathan)).records.map((r) => r.record.name)).toEqual(['Bench', 'Back Squat'])
  })

  it('syncs tombstones', async () => {
    await pushAs(nathan, [exercise('e1', 'Squat', 100)])
    const { cursor } = await pullAs(nathan)
    await pushAs(nathan, [exercise('e1', 'Squat', 200, { deleted: true })])
    expect((await pullAs(nathan, cursor)).records).toEqual([exercise('e1', 'Squat', 200, { deleted: true })])
  })

  it('pages pulls with a cursor and a more flag', async () => {
    await pushAs(nathan, [exercise('a', 'A', 1), exercise('b', 'B', 1), exercise('c', 'C', 1)])
    const first = await pull(env.DB, nathan, 0, 2)
    expect(first.records.map((r) => r.record.id)).toEqual(['a', 'b'])
    expect(first.more).toBe(true)
    const second = await pull(env.DB, nathan, first.cursor, 2)
    expect(second.records.map((r) => r.record.id)).toEqual(['c'])
    expect(second).toMatchObject({ cursor: 3, more: false })
  })

  it.each([
    ['an unknown table', [{ table: 'lifters', record: { id: 'x', updatedAt: 1, deleted: false } }]],
    ['a record without an id', [{ table: 'exercises', record: { updatedAt: 1, deleted: false } }]],
    ['a non-numeric updatedAt', [{ table: 'exercises', record: { id: 'x', updatedAt: '1', deleted: false } }]],
    ['a missing deleted flag', [{ table: 'exercises', record: { id: 'x', updatedAt: 1 } }]],
    ['too many records', Array.from({ length: MAX_PUSH + 1 }, (_, i) => exercise(`e${i}`, 'E', 1))],
  ])('rejects a push with %s and stores nothing', async (_, records) => {
    const res = await pushAs(nathan, [exercise('ok', 'Fine', 1), ...records])
    expect(res.status).toBe(400)
    expect((await pullAs(nathan)).records).toEqual([])
  })

  it('rejects a push that isn’t JSON, and a bad cursor', async () => {
    const form = await call(nathan, '/api/sync/push', { method: 'POST', body: 'records=1' })
    expect(form.status).toBe(415)
    expect((await call(nathan, '/api/sync/pull?since=-1')).status).toBe(400)
    expect((await call(nathan, '/api/sync/push')).status).toBe(405)
  })

  it('needs a valid Access token', async () => {
    const res = await handleApi(req('/api/sync/pull'), env, keys)
    expect(res.status).toBe(401)
  })
})
