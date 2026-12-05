# 1. Sync with a Worker + D1 push/pull, partitioned per lifter

Date: 2026-12-05. Status: accepted.

## Context

Lift is local-first: each phone keeps its data in IndexedDB through Dexie and must work with no signal. Sync is in the MVP as backup and multi-device for one lifter. Lifters share nothing. The options are compared in [docs/research/cloudflare-sync.md](../research/cloudflare-sync.md).

## Decision

- A Cloudflare Worker with D1 and a hand-rolled push/pull. Dexie stays the on-device store and the UI's source of truth.
- Every synced record has a client UUID, `updatedAt` and a `deleted` tombstone; the server stamps a monotonic `seq`. Push upserts where `updatedAt` is newer (per-record last-write-wins); pull returns records with `seq` above the client's cursor.
- Every row is keyed by the lifter's Cloudflare Access email, taken from the verified Access JWT. The Worker never reads or returns another email's rows.
- Workouts, Programs and Sessions are stored as whole records (planned exercises and logged sets embedded), so last-write-wins applies to the whole record.

## Consequences

- A few hundred lines of protocol we own and can test; no third-party sync service.
- Conflicts only arise between one lifter's own devices; the newer edit wins and the older is lost, which is acceptable for one person on two devices.
- Live push between devices is not supported. One Durable Object per lifter is the upgrade path if it's ever wanted.
