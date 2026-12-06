import { db } from './db'
import type { SyncedFields, SyncedTableName, SyncedTables } from './types'

/** A record as screens write it: id is optional, sync fields are stamped here. */
export type Draft<T extends SyncedFields> = Omit<T, keyof SyncedFields> & { id?: string }

export function newId(): string {
  return crypto.randomUUID()
}

const writeListeners = new Set<() => void>()

/** Calls `listener` after every local write; returns an unsubscribe. Sync uses it. */
export function onLocalWrite(listener: () => void): () => void {
  writeListeners.add(listener)
  return () => writeListeners.delete(listener)
}

function notifyWrite() {
  for (const listener of writeListeners) listener()
}

function table<N extends SyncedTableName>(name: N) {
  return db.table<SyncedTables[N], string>(name)
}

/** Every record in a table that hasn't been deleted. */
export async function listRecords<N extends SyncedTableName>(name: N): Promise<SyncedTables[N][]> {
  const all = await table(name).toArray()
  return all.filter((r) => !r.deleted)
}

/** One record by id, or undefined if missing or deleted. */
export async function getRecord<N extends SyncedTableName>(
  name: N,
  id: string,
): Promise<SyncedTables[N] | undefined> {
  const record = await table(name).get(id)
  return record && !record.deleted ? record : undefined
}

/**
 * Create or replace a record. Stamps id, updatedAt and deleted, and queues
 * the record in the outbox for the next sync push, in one transaction.
 */
export async function saveRecord<N extends SyncedTableName>(
  name: N,
  draft: Draft<SyncedTables[N]>,
): Promise<SyncedTables[N]> {
  const record = {
    ...draft,
    id: draft.id ?? newId(),
    updatedAt: Date.now(),
    deleted: false,
  } as SyncedTables[N]
  await db.transaction('rw', table(name), db.outbox, async () => {
    await table(name).put(record)
    await db.outbox.put({ table: name, recordId: record.id })
  })
  notifyWrite()
  return record
}

/** Soft-delete: keeps a tombstone so the delete syncs. */
export async function deleteRecord(name: SyncedTableName, id: string): Promise<void> {
  await db.transaction('rw', table(name), db.outbox, async () => {
    const existing = await table(name).get(id)
    if (!existing || existing.deleted) return
    await table(name).put({ ...existing, deleted: true, updatedAt: Date.now() })
    await db.outbox.put({ table: name, recordId: id })
  })
  notifyWrite()
}
