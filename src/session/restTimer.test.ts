import { describe, expect, it } from 'vitest'
import { adjustRest, formatRest, remainingMs, REST_OVER_MS, restState, startRest, timerFor } from './restTimer'

const T0 = 1_000_000

describe('rest timer', () => {
  it('stores an end timestamp and counts down from it', () => {
    const t = startRest('s1', 90, T0)
    expect(t).toEqual({ sessionId: 's1', endsAt: T0 + 90_000, durationMs: 90_000 })
    expect(remainingMs(t, T0 + 30_000)).toBe(60_000)
    expect(remainingMs(t, T0 + 200_000)).toBe(0)
    // A clock a tick behind the start still reads the full length.
    expect(remainingMs(t, T0 - 5_000)).toBe(90_000)
  })

  it('is resting with a draining fraction, then over for about 8 s, then gone', () => {
    const t = startRest('s1', 60, T0)
    expect(restState(undefined, T0)).toEqual({ kind: 'none' })
    expect(restState(t, T0)).toEqual({ kind: 'resting', remainingMs: 60_000, fraction: 1 })
    expect(restState(t, T0 + 45_000)).toEqual({ kind: 'resting', remainingMs: 15_000, fraction: 0.25 })
    expect(restState(t, T0 + 60_000)).toEqual({ kind: 'over' })
    expect(restState(t, T0 + 60_000 + REST_OVER_MS - 1)).toEqual({ kind: 'over' })
    expect(restState(t, T0 + 60_000 + REST_OVER_MS)).toEqual({ kind: 'none' })
  })

  it('adds 30 s, growing the line, and takes 15 s, never past now', () => {
    const t = startRest('s1', 30, T0)
    const plus = adjustRest(t, 30, T0 + 10_000)
    expect(plus.endsAt).toBe(T0 + 60_000)
    expect(plus.durationMs).toBe(50_000)
    const minus = adjustRest(plus, -15, T0 + 10_000)
    expect(minus.endsAt).toBe(T0 + 45_000)
    expect(minus.durationMs).toBe(50_000)
    const ended = adjustRest(startRest('s1', 30, T0), -15, T0 + 20_000)
    expect(ended.endsAt).toBe(T0 + 20_000)
    expect(restState(ended, T0 + 20_000)).toEqual({ kind: 'over' })
  })

  it('formats m:ss rounding up', () => {
    expect(formatRest(90_000)).toBe('1:30')
    expect(formatRest(300_000)).toBe('5:00')
    expect(formatRest(59_001)).toBe('1:00')
    expect(formatRest(500)).toBe('0:01')
    expect(formatRest(0)).toBe('0:00')
    expect(formatRest(-5)).toBe('0:00')
  })

  it('only applies to the in-progress Session it was started in', () => {
    const t = startRest('s1', 30, T0)
    expect(timerFor(t, { id: 's1', status: 'in_progress' })).toBe(t)
    expect(timerFor(t, { id: 's2', status: 'in_progress' })).toBeUndefined()
    expect(timerFor(t, { id: 's1', status: 'finished' })).toBeUndefined()
    expect(timerFor(null, { id: 's1', status: 'in_progress' })).toBeUndefined()
    expect(timerFor(t, null)).toBeUndefined()
  })
})
