// Verifies the Cloudflare Access JWT that Access adds to every request it
// lets through (ADR 0002). Access already blocks unauthenticated traffic; this
// check makes sure the Worker never trusts a request that didn't come through
// this team's Access application, and gives handlers the lifter's email.

export interface AccessConfig {
  /** e.g. "nathancooley.cloudflareaccess.com" */
  teamDomain: string
  /** The Access application's AUD tag. */
  aud: string
}

/**
 * Who Access let through: a person signed in by email, or a service token
 * (no email; Access puts the token's Client ID in `common_name`).
 */
export type AccessIdentity = { email: string } | { serviceToken: string }

/** JWKs by key id. Injected so tests can sign tokens with a local key. */
export type KeySource = (config: AccessConfig) => Promise<JsonWebKey[]>

const ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const
const CLOCK_SKEW_SECONDS = 60
const CERTS_TTL_MS = 60 * 60 * 1000

let certsCache: { url: string; keys: JsonWebKey[]; fetchedAt: number } | undefined

/** Reads the team's public keys from Access, cached for an hour per isolate. */
export const fetchAccessKeys: KeySource = async ({ teamDomain }) => {
  const url = `https://${teamDomain}/cdn-cgi/access/certs`
  if (certsCache && certsCache.url === url && Date.now() - certsCache.fetchedAt < CERTS_TTL_MS) {
    return certsCache.keys
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Access certs: HTTP ${res.status}`)
  const { keys } = (await res.json()) as { keys: JsonWebKey[] }
  certsCache = { url, keys, fetchedAt: Date.now() }
  return keys
}

function base64UrlDecode(part: string): Uint8Array<ArrayBuffer> {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function decodeJson(part: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(base64UrlDecode(part))) as Record<string, unknown>
}

/**
 * Returns the identity in a valid Access token, or null for anything else:
 * missing, malformed, wrong signature, wrong AUD or issuer, expired, or
 * neither an email nor a service token.
 */
export async function verifyAccessJwt(
  token: string | null,
  config: AccessConfig,
  keys: KeySource = fetchAccessKeys,
  now: number = Date.now(),
): Promise<AccessIdentity | null> {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerPart, payloadPart, signaturePart] = parts

  let header: Record<string, unknown>
  let payload: Record<string, unknown>
  try {
    header = decodeJson(headerPart)
    payload = decodeJson(payloadPart)
  } catch {
    return null
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null

  const jwk = (await keys(config)).find((k) => (k as { kid?: string }).kid === header.kid)
  if (!jwk) return null

  const key = await crypto.subtle.importKey('jwk', jwk, ALGORITHM, false, ['verify'])
  const valid = await crypto.subtle.verify(
    ALGORITHM,
    key,
    base64UrlDecode(signaturePart),
    new TextEncoder().encode(`${headerPart}.${payloadPart}`),
  )
  if (!valid) return null

  const seconds = now / 1000
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
  if (!aud.includes(config.aud)) return null
  if (payload.iss !== `https://${config.teamDomain}`) return null
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SECONDS < seconds) return null
  if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_SECONDS > seconds) return null
  if (typeof payload.email === 'string' && payload.email !== '') {
    return { email: payload.email.toLowerCase() }
  }
  if (typeof payload.common_name === 'string' && payload.common_name !== '') {
    return { serviceToken: payload.common_name }
  }
  return null
}
