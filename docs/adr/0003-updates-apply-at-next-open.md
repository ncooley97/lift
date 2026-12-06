# 3. App updates apply at the next open

Date: 2026-12-05. Status: accepted.

## Context

A deploy can land while a lifter is mid-Session. Nathan chose updates that apply on their own, without a prompt.

## Decision

- The service worker downloads a new version in the background but never takes over a running app; the new version runs the next time the app is opened. No update banner.
- The in-progress Session is written to IndexedDB on every change, so a fresh open on a new version resumes it.
- On-device schema changes go through Dexie versions that migrate on open and must keep an in-progress Session readable.

## Consequences

- A lifter may run an old version for a while after a deploy, so the sync API must accept the previous client version's records.
