// One sync run: push the outbox, then pull everything newer than the cursor
// (ADR 0001). Talks to Dexie directly so pulled records skip the outbox.
import { db } from '../data/db'
import { getMeta, setMeta } from '../data/meta'
import type { OutboxEntry, SyncedFields, SyncedTableName } from '../data/types'
import { checkSignIn } from '../auth/api'
import { MAX_PUSH, SYNCED_TABLES, type PullResponse, type WireRecord } from '../../worker/protocol'
import { pullPage, pushRecords, SyncStopped, type SyncStop } from './api'

// The wire list and the device's tables must name the same five tables.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const tablesMatch: Same<(typeof SYNCED_TABLES)[number], SyncedTableName> = true
void tablesMatch

/** Local-only meta keys. */
export const SYNC_EMAIL = 'sync.email'
export const SYNC_CURSOR = 'sync.cursor'
export const LAST_SYNCED_AT = 'sync.lastSyncedAt'

export type SyncResult = { state: 'synced' } | SyncStop

const syncedTables = () => SYNCED_TABLES.map((name) => db.table<SyncedFields, string>(name))

/** The lifter this device's data syncs as, if it has synced yet. */
export function getSyncEmail(): Promise<string | undefined> {
  return getMeta<string>(SYNC_EMAIL)
}

/** True when the device holds no records at all (tombstones count). */
export async function isLocalStoreEmpty(): Promise<boolean> {
  const counts = await Promise.all([...syncedTables().map((t) => t.count()), db.outbox.count()])
  return counts.every((n) => n === 0)
}

export async function runSync(fetchFn: typeof fetch = fetch, now: () => number = Date.now): Promise<SyncResult> {
  try {
    const lifter = await syncEmail(fetchFn)
    await push(fetchFn, lifter)
    await pull(fetchFn, lifter)
    await setMeta(LAST_SYNCED_AT, now())
    return { state: 'synced' }
  } catch (err) {
    if (err instanceof SyncStopped) return err.stop
    console.error('sync failed', err)
    return { state: 'error' }
  }
}

/**
 * The email this device's data belongs to. Bound on the first sync to whoever
 * is signed in then; from then on the Worker refuses any other email.
 */
async function syncEmail(fetchFn: typeof fetch): Promise<string> {
  const bound = await getSyncEmail()
  if (bound) return bound
  const me = await checkSignIn(fetchFn)
  if (me.state !== 'signed-in') throw new SyncStopped({ state: me.state })
  const email = me.email.toLowerCase()
  await setMeta(SYNC_EMAIL, email)
  return email
}

async function push(fetchFn: typeof fetch, lifter: string): Promise<void> {
  const entries = await db.outbox.toArray()
  for (let i = 0; i < entries.length; i += MAX_PUSH) {
    const chunk = entries.slice(i, i + MAX_PUSH)
    const sent: { entry: OutboxEntry; record: WireRecord }[] = []
    const gone: [string, string][] = []
    for (const entry of chunk) {
      const record = await db.table<WireRecord, string>(entry.table).get(entry.recordId)
      if (record) sent.push({ entry, record })
      else gone.push([entry.table, entry.recordId])
    }
    if (gone.length) await db.outbox.bulkDelete(gone)
    if (!sent.length) continue

    await pushRecords(fetchFn, lifter, { records: sent.map(({ entry, record }) => ({ table: entry.table, record })) })

    // Only clear entries whose record is still the version that was sent: an
    // edit made while the push was in flight stays queued for the next one.
    await db.transaction('rw', [db.outbox, ...syncedTables()], async () => {
      for (const { entry, record } of sent) {
        const current = await db.table<SyncedFields, string>(entry.table).get(entry.recordId)
        if (current?.updatedAt === record.updatedAt) await db.outbox.delete([entry.table, entry.recordId])
      }
    })
  }
}

async function pull(fetchFn: typeof fetch, lifter: string): Promise<void> {
  let more = true
  while (more) {
    const since = (await getMeta<number>(SYNC_CURSOR)) ?? 0
    const page = await pullPage(fetchFn, lifter, since)
    await applyPage(page)
    more = page.more && page.cursor > since
  }
}

/**
 * Writes a pulled page with bulkPut, never through saveRecord, so nothing is
 * queued to push back. A record only replaces a newer local one if it is
 * newer itself (last-write-wins), so an unpushed local edit that is newer
 * survives. Tables this version doesn't know (a newer app's) are skipped.
 * The records and the new cursor land in one transaction.
 */
export async function applyPage(page: PullResponse): Promise<void> {
  await db.transaction('rw', [db.outbox, db.meta, ...syncedTables()], async () => {
    const byTable = new Map<SyncedTableName, WireRecord[]>()
    for (const { table, record } of page.records) {
      if (!(SYNCED_TABLES as readonly string[]).includes(table)) continue
      const name = table as SyncedTableName
      const local = await db.table<SyncedFields, string>(name).get(record.id)
      if (local && local.updatedAt >= record.updatedAt) continue
      byTable.set(name, [...(byTable.get(name) ?? []), record])
      // The pulled version is newer than any queued local edit: nothing to push.
      await db.outbox.delete([name, record.id])
    }
    for (const [name, records] of byTable) await db.table(name).bulkPut(records)
    await db.meta.put({ key: SYNC_CURSOR, value: page.cursor })
  })
}
