# Lift

A phone-first gym workout tracker: a React PWA served by one Cloudflare Worker, with data kept on the phone (IndexedDB via Dexie) and synced per lifter to D1. Terms are in [CONTEXT.md](CONTEXT.md), decisions in [docs/adr](docs/adr), the MVP spec in issue #10.

## Develop

```sh
npm install
npm run dev        # Vite dev server (no service worker, no /api)
npm run preview    # build, then serve the app and /api from a local Worker + D1
npm run typecheck
npm test
npm run lint
```

## Layout

- `src/` the app. Screens live in `src/screens`; they read and write data only through `src/data` (never Dexie directly).
- `src/data/db.ts` the Dexie schema. Change it by adding a new version with an upgrade; never edit an existing version (ADR 0003).
- `worker/` the Worker: serves `dist/` as static assets and handles `/api/*`.
- `wrangler.jsonc` Worker and D1 config.

## Deploy

Every push to `main` runs the checks, then `wrangler deploy` from GitHub Actions using the `CLOUDFLARE_API_TOKEN` secret and `CLOUDFLARE_ACCOUNT_ID` variable. New versions reach phones the next time the app is opened (ADR 0003).
