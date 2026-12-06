import { db } from './db'

/** Local-only settings that never sync. */
export async function getMeta<T>(key: string): Promise<T | undefined> {
  const entry = await db.meta.get(key)
  return entry?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

/**
 * Ask the browser to keep IndexedDB from being evicted, so unsynced edits
 * survive. Runs at launch and asks until granted: a first launch in Safari
 * may be refused, and the installed app should still get asked.
 */
export async function requestPersistentStorage(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = navigator.storage,
): Promise<boolean> {
  if (!storage?.persist) return false
  if (await storage.persisted()) return true
  return storage.persist()
}
