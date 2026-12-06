import { describe, expect, it } from 'vitest'
import { formatHistoryDate, setsLogged } from './format'

describe('formatHistoryDate', () => {
  const now = new Date(2026, 11, 6, 18).getTime()
  it('is weekday, day and month this year', () => {
    expect(formatHistoryDate(new Date(2026, 11, 6, 9).getTime(), now)).toBe('Sun 6 Dec')
    expect(formatHistoryDate(new Date(2026, 0, 3).getTime(), now)).toBe('Sat 3 Jan')
  })
  it('adds the year for other years', () => {
    expect(formatHistoryDate(new Date(2025, 11, 6).getTime(), now)).toBe('Sat 6 Dec 2025')
  })
})

describe('setsLogged', () => {
  it('pluralizes', () => {
    expect(setsLogged(0)).toBe('0 sets logged')
    expect(setsLogged(1)).toBe('1 set logged')
    expect(setsLogged(12)).toBe('12 sets logged')
  })
})
