// When sync runs: on open, on `online`, when the app comes back to the
// foreground, a few seconds after any local write, and on Sync now. One run
// at a time; a request during a run queues one more run after it.
import { useSyncExternalStore } from 'react'
import { onLocalWrite } from '../data'
import { runSync, type SyncResult } from './engine'

export type SyncStatus = { state: 'idle' } | { state: 'syncing' } | SyncResult

let status: SyncStatus = { state: 'idle' }
const listeners = new Set<() => void>()
let fetchFn: typeof fetch = (...args) => fetch(...args)

function setStatus(next: SyncStatus) {
  status = next
  for (const listener of listeners) listener()
}

export function getSyncStatus(): SyncStatus {
  return status
}

export function subscribeSyncStatus(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribeSyncStatus, getSyncStatus)
}

let running: Promise<SyncStatus> | null = null
let queued: Promise<SyncStatus> | null = null

/** Syncs now, or right after the run in progress. Never throws. */
export function syncNow(): Promise<SyncStatus> {
  if (!running) {
    setStatus({ state: 'syncing' })
    running = runSync(fetchFn).then((result) => {
      running = null
      setStatus(result)
      return result
    })
    return running
  }
  queued ??= running.then(() => {
    queued = null
    return syncNow()
  })
  return queued
}

/** The run in progress, or a new one: for waiting on a sync, not forcing one. */
export function syncSoon(): Promise<SyncStatus> {
  return running ?? syncNow()
}

/**
 * Starts syncing in the background; returns a stop function. `fetch` is
 * swappable for tests.
 */
export function startAutoSync(options: { fetch?: typeof fetch; debounceMs?: number } = {}): () => void {
  if (options.fetch) fetchFn = options.fetch
  const debounceMs = options.debounceMs ?? 3000
  let timer: ReturnType<typeof setTimeout> | undefined

  const run = () => void syncNow()
  const onVisible = () => {
    if (document.visibilityState === 'visible') run()
  }
  const stopWrites = onLocalWrite(() => {
    clearTimeout(timer)
    timer = setTimeout(run, debounceMs)
  })
  window.addEventListener('online', run)
  document.addEventListener('visibilitychange', onVisible)
  run()

  return () => {
    clearTimeout(timer)
    stopWrites()
    window.removeEventListener('online', run)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

/** Tests only: swap the fetch used by syncNow and reset the status. */
export function resetSyncForTests(fetch: typeof globalThis.fetch) {
  fetchFn = fetch
  status = { state: 'idle' }
}
