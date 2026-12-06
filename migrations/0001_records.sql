-- Sync storage (ADR 0001): every synced record of every lifter, one row each.
-- payload is the whole record as the app sent it, unknown fields included, so
-- records from the previous or next app version round-trip (ADR 0003).
--
-- seq is the pull cursor: per lifter, each upsert takes MAX(seq) + 1 for that
-- lifter inside the push's D1 batch (a transaction, and D1 runs one write at a
-- time), so it only ever grows. That relies on rows never being hard-deleted:
-- deletes are tombstones (deleted = 1). Removing a lifter's highest row by hand
-- could hand its seq out again, and a device already past it would miss the
-- reused number. The unique (lifter_email, seq) index guards the invariant:
-- two writes can never share a seq; a clash fails the push, which retries.
CREATE TABLE records (
  lifter_email TEXT NOT NULL,
  table_name TEXT NOT NULL,
  id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (lifter_email, table_name, id)
);

CREATE UNIQUE INDEX records_lifter_seq ON records (lifter_email, seq);
