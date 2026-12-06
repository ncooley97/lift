// The app's side of the sync wire format (worker/protocol.ts).
import { LIFTER_HEADER, type PullResponse, type PushRequest } from '../../worker/protocol'

/** Why a sync stopped early. None of these block local use. */
export type SyncStop =
  /** Access answered instead of the Worker: the session expired. */
  | { state: 'signed-out' }
  /** No answer at all. */
  | { state: 'offline' }
  /** Signed in as someone else than the lifter this device's data belongs to. */
  | { state: 'paused'; signedInAs: string }
  /** The Worker answered with an error. Try again later. */
  | { state: 'error' }

export class SyncStopped extends Error {
  constructor(readonly stop: SyncStop) {
    super(stop.state)
  }
}

async function call<T>(fetchFn: typeof fetch, lifter: string, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetchFn(path, {
      ...init,
      // An expired Access session redirects to its login: stop, don't follow.
      redirect: 'manual',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { ...init.headers, [LIFTER_HEADER]: lifter },
    })
  } catch {
    throw new SyncStopped({ state: 'offline' })
  }
  let body: unknown
  try {
    body = await res.json()
  } catch {
    // Access's login page or a redirect, not our JSON.
    throw new SyncStopped({ state: 'signed-out' })
  }
  if (res.status === 401) throw new SyncStopped({ state: 'signed-out' })
  if (res.status === 409) {
    const email = (body as { email?: unknown }).email
    throw new SyncStopped({ state: 'paused', signedInAs: typeof email === 'string' ? email : '' })
  }
  if (!res.ok) throw new SyncStopped({ state: 'error' })
  return body as T
}

export function pushRecords(fetchFn: typeof fetch, lifter: string, request: PushRequest): Promise<unknown> {
  return call(fetchFn, lifter, '/api/sync/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
}

export function pullPage(fetchFn: typeof fetch, lifter: string, since: number): Promise<PullResponse> {
  return call(fetchFn, lifter, `/api/sync/pull?since=${since}`)
}
