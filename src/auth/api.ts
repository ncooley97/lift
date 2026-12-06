/**
 * Where this phone stands with Access (ADR 0002):
 * - signed-in: /api/me answered with the lifter's email.
 * - signed-out: Access answered instead of the Worker (a redirect to its
 *   login page, or anything that isn't our JSON). Sync pauses until the
 *   lifter signs in again; local use carries on.
 * - offline: the request never got an answer.
 */
export type SignIn =
  | { state: 'signed-in'; email: string }
  | { state: 'signed-out' }
  | { state: 'offline' }

/** A full-page visit here goes through the Access login and back to `/`. */
export const SIGN_IN_URL = '/api/auth/login'

export async function checkSignIn(fetchFn: typeof fetch = fetch): Promise<SignIn> {
  let res: Response
  try {
    // A redirect means Access wants a login. Following it would hit
    // cloudflareaccess.com cross-origin, so stop and treat it as signed out.
    res = await fetchFn('/api/me', { redirect: 'manual', credentials: 'same-origin', cache: 'no-store' })
  } catch {
    return { state: 'offline' }
  }
  if (!res.ok) return { state: 'signed-out' }
  try {
    const body = (await res.json()) as { email?: unknown }
    return typeof body.email === 'string' ? { state: 'signed-in', email: body.email } : { state: 'signed-out' }
  } catch {
    return { state: 'signed-out' }
  }
}
