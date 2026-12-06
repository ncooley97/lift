// Test double for the Worker's sync API (worker/sync.ts has its own tests
// against real SQLite). Same rules: per-email rows, last-write-wins, seq.
import { LIFTER_HEADER, PULL_LIMIT, type PullResponse, type PushRequest, type WireRecord } from '../../worker/protocol'

interface Row {
  email: string
  table: string
  record: WireRecord
  seq: number
}

export interface FakeServer {
  signedInAs: string
  pullLimit: number
  /** Every request path, in order. */
  calls: string[]
  /** Runs while a push is "in flight", after the server has stored it. */
  duringPush?: () => Promise<void>
  /** Replaces the next response, e.g. to act signed out. */
  respondWith?: () => Response
  put(table: string, record: WireRecord, email?: string): void
  records(email?: string): { table: string; record: WireRecord }[]
  fetch: typeof fetch
}

export function fakeServer(signedInAs: string): FakeServer {
  const rows = new Map<string, Row>()
  let seq = 0
  const server: FakeServer = {
    signedInAs,
    pullLimit: PULL_LIMIT,
    calls: [],

    put(table: string, record: WireRecord, email: string = server.signedInAs): void {
      const key = `${email}|${table}|${record.id}`
      const existing = rows.get(key)
      if (existing && existing.record.updatedAt >= record.updatedAt) return
      rows.set(key, { email, table, record, seq: ++seq })
    },

    records(email: string = server.signedInAs): { table: string; record: WireRecord }[] {
      return [...rows.values()].filter((r) => r.email === email).map(({ table, record }) => ({ table, record }))
    },

    fetch: (async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
      const url = new URL(String(input), 'https://lift.test')
      server.calls.push(url.pathname)
      if (server.respondWith) {
        const res = server.respondWith()
        server.respondWith = undefined
        return res
      }
      if (url.pathname === '/api/me') return Response.json({ email: server.signedInAs })
      if (new Headers(init.headers).get(LIFTER_HEADER) !== server.signedInAs) {
        return Response.json({ error: 'wrong_lifter', email: server.signedInAs }, { status: 409 })
      }
      if (url.pathname === '/api/sync/push') {
        const body = JSON.parse(String(init.body)) as PushRequest
        for (const { table, record } of body.records) server.put(table, record)
        await server.duringPush?.()
        return Response.json({ ok: true })
      }
      if (url.pathname === '/api/sync/pull') {
        const since = Number(url.searchParams.get('since'))
        const mine = [...rows.values()]
          .filter((r) => r.email === server.signedInAs && r.seq > since)
          .sort((a, b) => a.seq - b.seq)
        const page = mine.slice(0, server.pullLimit)
        const body: PullResponse = {
          records: page.map(({ table, record }) => ({ table, record })),
          cursor: page.length ? page[page.length - 1].seq : since,
          more: mine.length > page.length,
        }
        return Response.json(body)
      }
      return Response.json({ error: 'not_found' }, { status: 404 })
    }) as typeof fetch,
  }
  return server
}
