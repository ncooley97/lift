# 2. Cloudflare Access on /api only; sign in on first launch

Date: 2026-12-05. Status: accepted.

## Context

Identity comes from Cloudflare Access (one-time PIN to email). Nathan chose to sign in on first launch so every lifter's data is backed up from day one. The app must still open and work offline afterwards, and it is installed to the iPhone home screen.

## Decision

- Access protects `/api/*` only. The app shell, manifest and service worker are public static assets, so an expired Access session never stops the app from opening.
- First launch shows a sign-in screen; signing in is a full-page navigation to a protected `/api/auth/login` that redirects back to `/`. The app then reads `/api/me` for the email and asks for a display name.
- The Worker verifies the `Cf-Access-Jwt-Assertion` JWT against the team's public keys and uses its `email` claim as the lifter's identity.
- When the Access session expires, sync pauses and the app offers "Sign in again"; local use is never blocked.

## Consequences

- No accounts or passwords of our own.
- The Access redirect inside an installed iPhone app is the main risk and is proven on a real device before sync is built. Fallback: sign in from Safari, then install.
