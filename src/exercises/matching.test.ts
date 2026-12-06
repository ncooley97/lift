import { describe, expect, it } from 'vitest'
import { isSameName, matchName, nameKey, NEAR_MATCH, nearDuplicatePairs, similarity } from './matching'
import { nathansExercises } from './fixture'

describe('same-name matching', () => {
  it.each([
    ['goblet squat', 'Goblet Squat'],
    ['Pull up', 'Pull-up'],
    ['Romanian Deadlifts (DBs)', 'romanian deadlift (dumbbell)'],
    ['Single-Arm Cable Lateral Raise', 'Cable Lateral Raise (single arm)'],
    ['DB Lateral Raise', 'Dumbbell Lateral Raises'],
    ['BB Row', 'Barbell Row'],
    ['DB RDL', 'Dumbbell Romanian Deadlift'],
    ['Seated Calf Raises', 'seated calf raise'],
  ])('%s is the same as %s', (a, b) => {
    expect(isSameName(a, b)).toBe(true)
  })

  it.each([
    ['Barbell Row', 'Dumbbell Row'],
    ['Seated DB Shoulder Press', 'Seated DB shoulder raise'],
    ['Back Squat', 'Front Squat'],
    ['', ''],
    ['---', 'Back Squat'],
  ])('%s is not the same as %s', (a, b) => {
    expect(isSameName(a, b)).toBe(false)
  })

  it('keeps words ending in ss whole', () => {
    expect(nameKey('Bench Press')).toBe('bench press')
    expect(nameKey('Leg Presses')).toBe('leg press')
  })
})

describe('near-match score', () => {
  it('is high for a one-word slip', () => {
    expect(similarity('Seated DB Shoulder Press', 'Seated DB shoulder raise')).toBeGreaterThanOrEqual(NEAR_MATCH)
  })

  it('is cut when the equipment differs', () => {
    const same = similarity('Cable Lateral Raise', 'Cable Lateral Raises up')
    const other = similarity('Cable Lateral Raise', 'Band Lateral Raise')
    expect(other).toBeLessThan(NEAR_MATCH)
    expect(other).toBeLessThan(same)
  })

  it('is 1 for the same name and 0 for an empty one', () => {
    expect(similarity('Pull-up', 'pull up')).toBe(1)
    expect(similarity('', 'Pull-up')).toBe(0)
  })
})

describe('matchName', () => {
  const list = [
    { id: 'a', name: 'Seated DB Shoulder Press' },
    { id: 'b', name: 'Back Squat' },
  ]

  it('finds the same exercise', () => {
    expect(matchName('back squats', list)).toEqual({ kind: 'same', exercise: list[1] })
  })

  it('warns about a near match', () => {
    expect(matchName('Seated dumbbell shoulder raise', list)).toMatchObject({ kind: 'near', exercise: list[0] })
  })

  it('lets a different exercise through', () => {
    expect(matchName('Seated Cable Row', list)).toEqual({ kind: 'new' })
    expect(matchName('Front Squat', list)).toEqual({ kind: 'new' })
  })
})

describe("Nathan's exercises", () => {
  it('flag exactly the two real near-duplicate pairs', () => {
    const pairs = nearDuplicatePairs(nathansExercises.map((name) => ({ name })))
      .map(([a, b]) => [a.name, b.name].sort())
      .sort()
    expect(pairs).toEqual([
      ['Cable Lateral Raise (single arm)', 'Single-Arm Cable Lateral Raise'],
      ['Seated DB Shoulder Press', 'Seated DB shoulder raise'],
    ])
  })
})
