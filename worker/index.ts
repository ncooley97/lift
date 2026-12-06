export interface Env {
  DB: D1Database
}

export function json(body: unknown, init?: ResponseInit): Response {
  return Response.json(body, init)
}

export async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)

  if (url.pathname === '/api/health' && request.method === 'GET') {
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
