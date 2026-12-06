// The rest timer (#19): pure logic. A running timer is stored as an end
// timestamp, so the countdown is right however long the phone slept.

/** The rest times offered after logging a set, in seconds. */
export const REST_PRESETS = [30, 60, 90, 120, 180, 300] as const
/** The preset outlined before one has ever been used. */
export const DEFAULT_REST_SECONDS = 90
/** How long the green "Rest over" bar stays after the countdown hits zero. */
export const REST_OVER_MS = 8000

/** Local-only meta keys (never synced). */
export const REST_TIMER_KEY = 'restTimer'
export const REST_PRESET_KEY = 'restPresetSeconds'

export interface RestTimer {
  /** The Session it was started in; it shows only there. */
  sessionId: string
  /** When rest ends (epoch ms). */
  endsAt: number
  /** The full length, for the draining line. Grows with +30 s. */
  durationMs: number
}

export type RestState =
  | { kind: 'none' }
  | { kind: 'resting'; remainingMs: number; /** 1 when just started, draining to 0. */ fraction: number }
  | { kind: 'over' }

export function startRest(sessionId: string, seconds: number, now: number): RestTimer {
  return { sessionId, endsAt: now + seconds * 1000, durationMs: seconds * 1000 }
}

/** Time left, never more than the full length (the clock may lag a tick behind a fresh start). */
export function remainingMs(timer: RestTimer, now: number): number {
  return Math.min(timer.durationMs, Math.max(0, timer.endsAt - now))
}

/**
 * Add or take away time from a running timer. Taking away more than is left
 * ends it now. The line's full length grows if the time left exceeds it.
 */
export function adjustRest(timer: RestTimer, deltaSeconds: number, now: number): RestTimer {
  const endsAt = Math.max(now, timer.endsAt + deltaSeconds * 1000)
  return { ...timer, endsAt, durationMs: Math.max(timer.durationMs, endsAt - now) }
}

/** Resting until endsAt, then "Rest over" for REST_OVER_MS, then nothing. */
export function restState(timer: RestTimer | undefined, now: number): RestState {
  if (!timer) return { kind: 'none' }
  const left = remainingMs(timer, now)
  if (left > 0) {
    return { kind: 'resting', remainingMs: left, fraction: timer.durationMs > 0 ? Math.min(1, left / timer.durationMs) : 0 }
  }
  if (now - timer.endsAt < REST_OVER_MS) return { kind: 'over' }
  return { kind: 'none' }
}

/** m:ss, rounding up so it reads 0:01 until the very end. */
export function formatRest(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** The stored timer if it belongs to this in-progress Session, else undefined. */
export function timerFor(
  stored: RestTimer | null | undefined,
  session: { id: string; status: string } | null | undefined,
): RestTimer | undefined {
  if (!stored || !session || session.status !== 'in_progress' || stored.sessionId !== session.id) return undefined
  return stored
}
