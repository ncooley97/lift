import { fetchAccessKeys, verifyAccessJwt, type KeySource } from './access'
import { LIFTER_HEADER } from './protocol'
import { BadRequest, parsePush, parseSince, pull, push } from './sync'

export interface Env {
  DB: D1Database
  /** Access team domain, e.g. "nathancooley.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN: string
  /** The Access application's AUD tag. */
  ACCESS_AUD: string
  /**
   * Client ID of the service token automated tests use. Calls with it act as
   * TEST_LIFTER_EMAIL, a lifter of its own, so tests never touch a real
   * lifter's data. Unset: no service token is accepted.
   */
  ACCESS_TEST_TOKEN_ID?: string
}

/** The test lifter. `.invalid` can never be a real person's address. */
export const TEST_LIFTER_EMAIL = 'claude-tests@lift.invalid'

/** The caller every handler sees: always one lifter, by email. */
export interface Caller {
  email: string
}

export function json(body: unknown, init?: ResponseInit): Response {
  return Response.json(body, init)
}

/**
 * Every /api route runs behind this: no valid Access token, no answer.
 * Handlers get the caller's email and must scope all data to it.
 */
export async function handleApi(
  request: Request,
  env: Env,
  keys: KeySource = fetchAccessKeys,
): Promise<Response> {
  const identity = await verifyAccessJwt(
    request.headers.get('Cf-Access-Jwt-Assertion'),
    { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD },
    keys,
  )
  const caller = toCaller(identity, env)
  if (!caller) return json({ error: 'unauthorized' }, { status: 401 })
  return route(request, env, caller)
}

function toCaller(identity: Awaited<ReturnType<typeof verifyAccessJwt>>, env: Env): Caller | null {
  if (!identity) return null
  if ('email' in identity) return identity
  if (env.ACCESS_TEST_TOKEN_ID && identity.serviceToken === env.ACCESS_TEST_TOKEN_ID) {
    return { email: TEST_LIFTER_EMAIL }
  }
  return null
}

async function route(request: Request, env: Env, caller: Caller): Promise<Response> {
  const url = new URL(request.url)
  const get = request.method === 'GET'

  // "Sign in again": a full-page visit here goes through the Access login,
  // then lands back in the app.
  if (url.pathname === '/api/auth/login' && get) {
    return Response.redirect(new URL('/', url).toString(), 302)
  }

  if (url.pathname === '/api/me' && get) {
    return json({ email: caller.email }, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (url.pathname === '/api/health' && get) {
    const row = await env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>()
    return json({ ok: true, db: row?.ok === 1 })
  }

  if (url.pathname === '/api/sync/push' || url.pathname === '/api/sync/pull') {
    return sync(request, url, env, caller)
  }

  return json({ error: 'not_found' }, { status: 404 })
}

const noStore = { 'Cache-Control': 'no-store' }

async function sync(request: Request, url: URL, env: Env, caller: Caller): Promise<Response> {
  // The device says whose data it holds. Refuse rather than mix two lifters'.
  const lifter = request.headers.get(LIFTER_HEADER)?.toLowerCase()
  if (!lifter) return json({ error: 'bad_request', detail: `${LIFTER_HEADER} header required` }, { status: 400 })
  if (lifter !== caller.email) return json({ error: 'wrong_lifter', email: caller.email }, { status: 409 })

  try {
    if (url.pathname === '/api/sync/pull' && request.method === 'GET') {
      return json(await pull(env.DB, caller.email, parseSince(url)), { headers: noStore })
    }
    if (url.pathname === '/api/sync/push' && request.method === 'POST') {
      // JSON only: a cross-site form can't send it without a CORS preflight.
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
        return json({ error: 'bad_request', detail: 'Content-Type must be application/json' }, { status: 415 })
      }
      let body: unknown
      try {
        body = await request.json()
      } catch {
        throw new BadRequest('body must be JSON')
      }
      await push(env.DB, caller.email, parsePush(body))
      return json({ ok: true }, { headers: noStore })
    }
  } catch (err) {
    if (err instanceof BadRequest) return json({ error: 'bad_request', detail: err.message }, { status: 400 })
    throw err
  }
  return json({ error: 'method_not_allowed' }, { status: 405 })
}

export default {
  fetch(request, env) {
    return handleApi(request, env)
  },
} satisfies ExportedHandler<Env>
