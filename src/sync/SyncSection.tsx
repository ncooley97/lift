import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../data/db'
import { getMeta } from '../data/meta'
import { syncNow, useSyncStatus, type SyncStatus } from './controller'
import { getSyncEmail, LAST_SYNCED_AT } from './engine'
import { formatSince } from './format'

/** Settings: last synced, pending changes, Sync now, and why sync is stopped. */
export function SyncSection() {
  const status = useSyncStatus()
  const info = useLiveQuery(async () => ({
    pending: await db.outbox.count(),
    lastSyncedAt: await getMeta<number>(LAST_SYNCED_AT),
    owner: await getSyncEmail(),
  }))
  const now = useNow()
  const syncing = status.state === 'syncing'

  return (
    <section className="section sync" aria-label="Sync">
      <h3>Sync</h3>
      <dl className="sync-facts">
        <div>
          <dt>Last synced</dt>
          <dd>{info?.lastSyncedAt ? formatSince(info.lastSyncedAt, now) : 'Never'}</dd>
        </div>
        <div>
          <dt>Pending changes</dt>
          <dd>{info?.pending ?? ''}</dd>
        </div>
      </dl>
      <StatusLine status={status} owner={info?.owner} />
      <button type="button" className="secondary" onClick={() => void syncNow()} disabled={syncing}>
        {syncing ? 'Syncing…' : 'Sync now'}
      </button>
    </section>
  )
}

function StatusLine({ status, owner }: { status: SyncStatus; owner?: string }) {
  switch (status.state) {
    case 'paused':
      return (
        <p className="warning" aria-live="polite">
          This phone’s data belongs to {owner ?? 'another lifter'}. You’re signed in as{' '}
          {status.signedInAs || 'someone else'}, so sync is paused.
        </p>
      )
    case 'signed-out':
      return <p className="muted" aria-live="polite">Signed out. Sign in again to sync; everything stays on this phone.</p>
    case 'offline':
      return <p className="muted" aria-live="polite">Offline. Changes sync when you’re back online.</p>
    case 'error':
      return <p className="muted" aria-live="polite">Couldn’t sync just now. It will try again.</p>
    default:
      return null
  }
}

/** The current time, refreshed every half minute so "5 min ago" stays true. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  return now
}
