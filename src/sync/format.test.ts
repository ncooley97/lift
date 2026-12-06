import { describe, expect, it } from 'vitest'
import { formatSince } from './format'

describe('formatSince', () => {
  const now = 10 * 24 * 3600_000
  it.each([
    [now - 30_000, 'just now'],
    [now - 5 * 60_000, '5 min ago'],
    [now - 3 * 3600_000, '3 h ago'],
    [now - 30 * 3600_000, 'yesterday'],
    [now - 3 * 24 * 3600_000, '3 days ago'],
  ])('formats %d', (then, text) => {
    expect(formatSince(then, now)).toBe(text)
  })
})
