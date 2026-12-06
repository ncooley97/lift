import { describe, expect, it } from 'vitest'
import { formatSet, formatTarget } from './format'

describe('formatTarget', () => {
  it('shows sets, range, unit and per side', () => {
    expect(formatTarget({ sets: 4, min: 4, max: 6, unit: 'reps', perSide: false })).toBe('4 × 4–6')
    expect(formatTarget({ sets: 3, min: 45, max: 45, unit: 'seconds', perSide: false })).toBe('3 × 45 s')
    expect(formatTarget({ sets: 3, min: 10, max: 10, unit: 'reps', perSide: true })).toBe('3 × 10 /side')
  })
})

describe('formatSet', () => {
  it('shows weight and reps, BW for no weight', () => {
    expect(formatSet({ weight: 135, reps: 5 })).toBe('135 × 5')
    expect(formatSet({ weight: 22.5, reps: 8 })).toBe('22.5 × 8')
    expect(formatSet({ reps: 12 })).toBe('BW × 12')
    expect(formatSet({})).toBe('')
  })
})
