# Cloudflare sync approach for Lift

> **Superseded in part** (2026-12-05): lifters share nothing, so the "household-wide" scoping and household secret below are replaced by per-lifter data keyed by the Cloudflare Access email. See [ADR 0001](../adr/0001-sync-worker-d1-per-lifter.md). The Worker + D1 push/pull recommendation stands.

Research for [issue #2](https://github.com/ncooley97/lift/issues/2). Sources checked 2026-12-05.

## Question

Which Cloudflare-hosted approach should Lift use to sync on-device Dexie (IndexedDB) data to an external DB, so two **Lifters** share **Workouts** and **Programs** (and **Exercises**) while each keeps their own **Sessions**? Data volume is tiny and there are no accounts yet.

## Recommendation

**Worker + D1 with a hand-rolled push/pull, and Dexie stays the source of truth on the phone.**

- Dexie is already the local store. Every engine that ships its own client (LiveStore, PowerSync, Zero, TinyBase) would replace Dexie rather than sync it. The only engine built for Dexie, Dexie Cloud, runs on Dexie's servers rather than Cloudflare and is built around per-user email login.
- With roughly five tables, two writers and kilobytes of data, a push/pull protocol is a few hundred lines we fully understand: a server-assigned change sequence, a "pull everything since N" endpoint, per-row last-write-wins and tombstones for deletes.
- It costs nothing. Two lifters come nowhere near the free D1 and Workers limits, and requests for static assets are free and don't count against them.
- D1 has the better tooling for a hobby app: SQL from the dashboard or `wrangler d1 execute`, migrations, and Time Travel restore that is always on (7 days on Free).
- One Durable Object per household is the natural upgrade path if we later want live push over WebSockets. The push/pull protocol carries over unchanged. Only the storage and transport behind the Worker would change.

**Runner-up: Dexie Cloud (SaaS free tier).** It needs the least code by far and fits our data model (private realm per user plus a shared realm). It loses on two points: it isn't Cloudflare-hosted, and it brings in login and accounts, which we've deferred. Revisit it if hand-rolled sync turns out painful.

## Comparison

| Option | Fit with Dexie | Offline | Conflicts | Free-tier cost for 2 users | Code we own | Maturity (late 2026) |
|---|---|---|---|---|---|---|
| **Worker + D1, hand-rolled** | Native: Dexie stays the store, we add a change log plus push/pull | Full. Phone works offline and syncs when online | Whatever we write. Per-row LWW is enough here | $0 | Worker endpoints, D1 schema, client sync loop (small) | D1 and Workers are GA |
| **Durable Object (SQLite) per household** | Same as D1 | Same | Same, and the DO's single thread serialises writes for free | $0 | Same as D1 plus DO class and binding | GA, with storage billing live since Jan 2026 (still free on the Free plan) |
| **Dexie Cloud** | Built for Dexie (`dexie-cloud-addon`) | Full | Server re-runs operations. Per-property LWW, with set and number ops merged | $0 on the free tier (3 production users) | Almost none: schema, realms, members | Production. Addon 4.4.16 (Oct 2026) |
| **LiveStore** (`@livestore/sync-cf`) | Replaces Dexie (event-sourced, SQLite WASM) | Full | Event log, rebase on pull | $0 (runs on our DO or D1) | Event and materializer definitions. Rewrite the data layer | Pre-1.0 (0.5.1, Nov 2026) |
| **PowerSync** | Replaces Dexie (SQLite client) | Full | Writes go through our own backend API, which resolves conflicts | Free tier, but projects deactivate after 1 week idle. Needs Postgres, MongoDB, MySQL or SQL Server. No D1 | Backend upload API, sync rules, Postgres | Mature, actively released |
| **Zero** (Rocicorp) | Replaces Dexie | Partial. Not offline-first for writes | Server-authoritative mutators | Self-hosted zero-cache (Docker plus Postgres with logical replication). Can't run on Workers | Postgres, zero-cache server, mutate/query API | 1.0 GA (Mar 2026), now 1.12 |
| **Replicache** | Replaces Dexie | Full | Server-authoritative mutators (we write push/pull) | Free, open source | Push/pull server and mutators | Maintenance mode. No new features |
| **TinyBase + `WsServerDurableObject`** | Replaces Dexie (MergeableStore CRDT) | Yes, with a local persister | CRDT (automatic) | $0 (runs on a DO) | Little server code, but a new client data model | Mature library (10.1.0, Dec 2026) |

## Details

### Cloudflare free-tier limits (shared by the D1 and DO options)

- Workers Free: 100,000 requests a day and 10 ms CPU per invocation. Requests for static assets are "free and unlimited", so serving the PWA doesn't use that quota. ([Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/))
- D1 Free: 5M rows read and 100k rows written a day, 5 GB storage, 10 databases. Over a daily limit, D1 returns errors until 00:00 UTC. ([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/))
- D1 Time Travel is always on, with 7 days of retention on Free and 30 on Paid. ([D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/))
- SQLite-backed Durable Objects on Free: 100k requests and 13,000 GB-s a day, 5M rows read and 100k rows written a day, 5 GB stored. Incoming WebSocket messages bill at 20:1, and hibernated objects aren't billed for duration. ([DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing))
- DO SQLite storage billing started 2026-01-07, but Workers Free users "will not be charged". ([changelog](https://developers.cloudflare.com/changelog/2026-01-07-durable-objects-sqlite-storage-billing))
- DO SQLite has 30-day point-in-time recovery. ([SQL storage API](https://developers.cloudflare.com/durable-objects/api/sql-storage)) The page doesn't say whether this is on the Free plan.

Two lifters logging a few dozen sets a day use well under 0.1% of any of these limits.

### Worker + D1, hand-rolled push/pull (recommended)

Sketch of the protocol (to be pinned down in an ADR):

1. Every synced row has a client-generated UUID id, `updatedAt`, `deleted` (a tombstone) and, on the server, a `seq` assigned at write time.
2. **Push.** The client sends rows changed since its last successful push, found through a Dexie `dirty` flag or an outbox table filled by Dexie hooks. In one D1 batch, the server upserts each row if its `updatedAt` is newer and stamps the next `seq`.
3. **Pull.** The client sends `since=<last seq>`, gets every row with a higher `seq`, and applies them with `bulkPut`.
4. **Scoping.** Workouts, Programs and Exercises are household-wide. Sessions, Logged Sets and Notes carry a `lifterId`. Both lifters can pull everything, and the UI filters by Lifter. With no accounts, "auth" is a shared household secret held in the Worker.
5. Sync runs on app start, on `online` events and after finishing a Session. No WebSockets are needed.

Conflicts are rare: two people rarely edit the same Workout at the same moment, and Sessions are single-writer by construction. So per-row LWW is acceptable.

Dexie's own generic sync framework, Dexie.Syncable, is superseded: the Dexie docs say `dexie-cloud-addon` "replaces Dexie.Syncable". ([Dexie.Syncable docs](https://dexie.org/docs/Syncable/Dexie.Syncable.js)) We shouldn't build on it.

### One Durable Object (SQLite) per household

The same protocol as above, but the Worker forwards to `env.HOUSEHOLD.idFromName("household")`, and the DO stores rows in its embedded SQLite. Upsides: writes are serialised by the single-threaded object, and WebSocket hibernation allows live updates without paying for idle time. Downsides: no dashboard SQL console like D1's, more wiring, and with one household its isolation buys nothing. It is the better choice only if we want real-time push between phones. Sources: [DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing), [SQL storage API](https://developers.cloudflare.com/durable-objects/api/sql-storage).

### Dexie Cloud

- An add-on to the existing Dexie DB. Data is private to each user by default, and sharing works by creating a realm and inviting members by email. Members get read-only access unless granted permissions. ([access control](https://old.dexie.org/cloud/docs/access-control))
- Consistency is server-authoritative. Operations sync to the server, which re-runs them against current data. Concurrent edits to different properties merge, and the same property is last-write-wins. `put()` replaces the whole object, and a transaction that fails on the server is rolled back on the client. ([consistency](https://dexie.org/cloud/docs/consistency))
- The free tier is €0 for 3 production users, 100 MB, 10 connections and 10 DBs. Pro is €0.12 per user a month. Self-hosting is on-prem only (€3,495 one-time, Docker, with AWS and Azure mentioned) and doesn't run on Cloudflare. ([pricing](https://dexie.org/pricing))
- The catch for Lift: the sharing model is built on authenticated users (`db.cloud.login()`, email OTP), and the service is hosted by Dexie, not Cloudflare. ([addon docs](https://dexie.org/cloud/docs/dexie-cloud-addon))

### LiveStore

- An event-sourced client store on SQLite WASM. Its Cloudflare provider `@livestore/sync-cf` supports WebSocket (with hibernation), HTTP or DO-RPC transports, and stores data in D1 or DO SQLite. ([sync-cf README](https://cdn.jsdelivr.net/npm/@livestore/sync-cf@0.4.0/README.md), [LiveStore README](https://cdn.jsdelivr.net/npm/@livestore/livestore@0.4.0/README.md))
- It is still pre-1.0: npm `latest` is 0.5.1 (2026-11-25), and the docs have an "upgrading from 0.4 to 0.5" guide. ([docs](https://docs.livestore.dev/))
- It is the best Cloudflare-native engine, but adopting it means dropping Dexie and moving to event sourcing.

### PowerSync

- Syncs a client-side SQLite with a backend source database: Postgres, MongoDB, MySQL, SQL Server, or Azure DocumentDB (alpha). D1 isn't supported, so we would need an external database. ([pricing](https://powersync.com/pricing), [overview](https://docs.powersync.com/intro/powersync-overview.md))
- The free tier gives 2 GB synced a month and 50 concurrent clients, but "free projects are deactivated after 1 week of inactivity". Pro starts at $49 a month. ([pricing](https://powersync.com/pricing))
- Too much infrastructure for two users.

### Zero and Replicache (Rocicorp)

- Zero has been 1.0 and "generally available and fully-supported" since March 2026 ([status](https://zero.rocicorp.dev/docs/status.mdx.md)), and npm has 1.12.0. Self-hosting needs Postgres with `wal_level=logical`, the `rocicorp/zero` container with a persistent SQLite replica, and our own query and mutate API. The docs' deployment examples are Docker, Fly.io, AWS and Kubernetes, not Workers. ([self-host](https://zero.rocicorp.dev/docs/self-host.md))
- Replicache is "now in maintenance mode": open source and free, but with no new features. Users are pointed to Zero. ([replicache.dev](https://replicache.dev/))
- Neither fits: Zero needs non-Cloudflare infrastructure, and Replicache is end-of-line and still leaves the server to us.

### TinyBase (another option found)

- `MergeableStore` (a CRDT) syncs over WebSocket to a `WsServerDurableObject`, and data is saved on the server with `createDurableObjectSqlStoragePersister`. ([TinyBase on Durable Objects](https://tinybase.org/guides/integrations/cloudflare-durable-objects))
- It is a very small server footprint on Cloudflare, but it replaces Dexie as the client data model. It is worth knowing about if we ever rewrite the data layer.

## Version check (npm, 2026-12-05)

`dexie` 4.4.7, `dexie-cloud-addon` 4.4.16, `@livestore/livestore` 0.5.1, `@powersync/web` 2.7.1, `@rocicorp/zero` 1.12.0, `replicache` 15.3.0, `tinybase` 10.1.0.

## Open questions

- Is Dexie Cloud's `requireAuth: false` or "zero-auth" mode usable for private data plus a shared realm without login? The docs mention zero-auth only for public data. ([access control](https://old.dexie.org/cloud/docs/access-control))
- Is DO point-in-time recovery available on the Workers Free plan? The docs don't say.
