// The sync wire format (ADR 0001), shared by the Worker and the app.
// Keep it free of Worker- or browser-only types: both sides compile it.

/** The tables that sync. A table not listed here is refused on push. */
export const SYNCED_TABLES = ['profile', 'exercises', 'workouts', 'programs', 'sessions'] as const

export type SyncTable = (typeof SYNCED_TABLES)[number]

/**
 * Every sync request names the lifter the device's data belongs to. The Worker
 * refuses (409 wrong_lifter) when it isn't the signed-in email, so one
 * lifter's data can never be pushed or pulled under another's.
 */
export const LIFTER_HEADER = 'Lift-Lifter'

/** Most records one push may carry. The app sends bigger outboxes in chunks. */
export const MAX_PUSH = 100

/** Most records one pull page returns; `more` says whether to ask again. */
export const PULL_LIMIT = 500

/** A record as stored on the device. Fields beyond these are kept as they are. */
export interface WireRecord {
  id: string
  updatedAt: number
  deleted: boolean
  [field: string]: unknown
}

export interface PushRequest {
  records: { table: SyncTable; record: WireRecord }[]
}

export interface PullResponse {
  /** In seq order. `table` may name a table a newer app version added. */
  records: { table: string; record: WireRecord }[]
  /** Pass as `since` next time: the last seq returned (or the old cursor). */
  cursor: number
  more: boolean
}
