# 2. Cloudflare Access on the whole Worker; sign in on first launch

Date: 2026-12-05, revised 2026-12-06. Status: accepted.

## Context

Identity comes from Cloudflare Access (one-time PIN to email). Nathan chose to sign in on first launch so every lifter's data is backed up from day one. The app must still open and work offline afterwards, and it is installed to the iPhone home screen.

Limiting Access to `/api/*` needs a self-hosted Access application, which needs a domain of our own on Cloudflare. Nathan chose not to buy one (2026-12-06), so the app runs on its free `workers.dev` URL with Cloudflare's one-click "Protect this Worker behind Access" (All traffic), which covers the whole Worker.

## Decision

- Access protects every request to the Worker. The first visit goes through the Access login, which is the "sign in on first launch" step. The app then reads `/api/me` for the email and asks for a display name.
- The Worker still verifies the `Cf-Access-Jwt-Assertion` JWT on `/api/*` against the team's public keys and AUD, and uses its `email` claim as the lifter's identity.
- Once installed, the service worker serves the app shell for every navigation except `/api/*`, so an expired Access session never stops the app from opening, online or offline.
- When the Access session expires, `/api` calls stop getting JSON; sync pauses and the app offers "Sign in again", a full-page navigation to `/api/auth/login` that goes through Access and redirects back to `/`. Local use is never blocked. Update checks also pause until the lifter signs in again.

## Consequences

- No accounts, passwords or domain of our own.
- The Access redirect inside an installed iPhone app is the main risk and is proven on a real device before sync is built. Fallback: sign in from Safari, then install.
- If a custom domain is added later, Access can be narrowed to `/api/*` with a self-hosted application and nothing else in this decision changes.

## Addendum 2026-12-06: test lifter for automated checks

- A Cloudflare Access service token, `claude-tests`, is allowed in by a Service Auth policy so cloud sessions can test the live app (`npm run smoke`). Its JWT has no email, so the Worker maps that one token's Client ID (`ACCESS_TEST_TOKEN_ID`) to a separate lifter, `claude-tests@lift.invalid`. Any other service token is rejected. Tests never see a real lifter's data.
- Revoking the token in Cloudflare cuts this off. The Client Secret lives only in the cloud environment's variables, never in the repo.
