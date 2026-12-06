import { fetchAccessKeys, verifyAccessJwt, type AccessIdentity, type KeySource } from './access'

export interface Env {
  DB: D1Database
  /** Access team domain, e.g. "nathancooley.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN: string
  /** The Access application's AUD tag. */
  ACCESS_AUD: string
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
  if (!identity) return json({ error: 'unauthorized' }, { status: 401 })
  return route(request, env, identity)
}

async function route(request: Request, env: Env, identity: AccessIdentity): Promise<Response> {
  const url = new URL(request.url)
  const get = request.method === 'GET'

  // "Sign in again": a full-page visit here goes through the Access login,
  // then lands back in the app.
  if (url.pathname === '/api/auth/login' && get) {
    return Response.redirect(new URL('/', url).toString(), 302)
  }

  if (url.pathname === '/api/me' && get) {
    return json({ email: identity.email }, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (url.pathname === '/api/health' && get) {
    const row = await env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>()
    return json({ ok: true, db: row?.ok === 1 })
  }

  return json({ error: 'not_found' }, { status: 404 })
}

export default {
  fetch(request, env) {
    return handleApi(request, env)
  },
} satisfies ExportedHandler<Env>
