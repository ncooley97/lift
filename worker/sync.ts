// Push and pull for one lifter (ADR 0001). Every query is scoped to the
// caller's email from the verified Access token; nothing here ever reads or
// writes another email's rows.
import { MAX_PUSH, PULL_LIMIT, SYNCED_TABLES, type PullResponse, type PushRequest, type WireRecord } from './protocol'

/** Records bigger than this are refused (D1 caps a row at 2 MB). */
const MAX_RECORD_BYTES = 1_000_000
const MAX_ID_LENGTH = 128

// Last-write-wins: an existing row only changes when the incoming updatedAt is
// newer. seq is the lifter's highest seq + 1 (see migrations/0001_records.sql).
const UPSERT = `
INSERT INTO records (lifter_email, table_name, id, updated_at, deleted, seq, payload)
VALUES (?1, ?2, ?3, ?4, ?5, (SELECT COALESCE(MAX(seq), 0) + 1 FROM records WHERE lifter_email = ?1), ?6)
ON CONFLICT (lifter_email, table_name, id) DO UPDATE SET
  updated_at = excluded.updated_at,
  deleted = excluded.deleted,
  seq = excluded.seq,
  payload = excluded.payload
WHERE excluded.updated_at > records.updated_at`

const PULL = `
SELECT table_name, payload, seq FROM records
WHERE lifter_email = ?1 AND seq > ?2
ORDER BY seq
LIMIT ?3`

export class BadRequest extends Error {}

/** Checks a push body's shape; keeps each record whole, unknown fields too. */
export function parsePush(body: unknown): PushRequest {
  if (!isObject(body) || !Array.isArray(body.records)) throw new BadRequest('records must be an array')
  if (body.records.length > MAX_PUSH) throw new BadRequest(`at most ${MAX_PUSH} records per push`)
  return {
    records: body.records.map((item: unknown, i) => {
      if (!isObject(item)) throw new BadRequest(`records[${i}] must be an object`)
      const { table, record } = item
      if (!(SYNCED_TABLES as readonly unknown[]).includes(table)) {
        throw new BadRequest(`records[${i}]: unknown table ${JSON.stringify(table)}`)
      }
      if (!isRecord(record)) throw new BadRequest(`records[${i}]: record needs id, updatedAt and deleted`)
      return { table: table as PushRequest['records'][number]['table'], record }
    }),
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRecord(value: unknown): value is WireRecord {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= MAX_ID_LENGTH &&
    typeof value.updatedAt === 'number' &&
    Number.isFinite(value.updatedAt) &&
    value.updatedAt >= 0 &&
    typeof value.deleted === 'boolean'
  )
}

/** Upserts every record in one D1 batch, so a push lands whole or not at all. */
export async function push(db: D1Database, email: string, request: PushRequest): Promise<void> {
  if (request.records.length === 0) return
  const statements = request.records.map(({ table, record }) => {
    const payload = JSON.stringify(record)
    if (payload.length > MAX_RECORD_BYTES) throw new BadRequest(`record ${record.id} is too large`)
    return db
      .prepare(UPSERT)
      .bind(email, table, record.id, Math.trunc(record.updatedAt), record.deleted ? 1 : 0, payload)
  })
  await db.batch(statements)
}

/** Parses `since` from a pull URL: a whole number, 0 when absent. */
export function parseSince(url: URL): number {
  const raw = url.searchParams.get('since') ?? '0'
  if (!/^\d{1,15}$/.test(raw)) throw new BadRequest('since must be a whole number')
  return Number(raw)
}

/** The lifter's records with seq above `since`, oldest first, one page at a time. */
export async function pull(db: D1Database, email: string, since: number, limit = PULL_LIMIT): Promise<PullResponse> {
  const { results } = await db
    .prepare(PULL)
    .bind(email, since, limit + 1)
    .all<{ table_name: string; payload: string; seq: number }>()
  const page = results.slice(0, limit)
  return {
    records: page.map((row) => ({ table: row.table_name, record: JSON.parse(row.payload) as WireRecord })),
    cursor: page.length ? page[page.length - 1].seq : since,
    more: results.length > limit,
  }
}
