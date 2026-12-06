import { beforeAll, describe, expect, it } from 'vitest'
import { handleApi, TEST_LIFTER_EMAIL, type Env } from './index'
import { verifyAccessJwt, type AccessConfig, type KeySource } from './access'

const config: AccessConfig = { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' }

const env = {
  DB: {
    prepare: () => ({ first: async () => ({ ok: 1 }) }),
  },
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
