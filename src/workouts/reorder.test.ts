import { describe, expect, it } from 'vitest'
import { dropIndex, shiftFor } from './reorder'

// Three 60px cards with an 8px gap.
const slots = [0, 68, 136].map((top) => ({ top, height: 60 }))

describe('dropIndex', () => {
  it('stays put for a small nudge', () => {
    expect(dropIndex(slots, 0, 20)).toBe(0)
    expect(dropIndex(slots, 1, -20)).toBe(1)
  })

  it('passes a card once its middle crosses that card’s middle', () => {
    expect(dropIndex(slots, 0, 70)).toBe(1)
    expect(dropIndex(slots, 0, 140)).toBe(2)
    expect(dropIndex(slots, 2, -70)).toBe(1)
    expect(dropIndex(slots, 2, -500)).toBe(0)
  })
})

describe('shiftFor', () => {
  it('slides the cards between from and to the other way', () => {
    expect([0, 1, 2].map((i) => shiftFor(i, 0, 2, 68))).toEqual([0, -68, -68])
    expect([0, 1, 2].map((i) => shiftFor(i, 2, 0, 68))).toEqual([68, 68, 0])
    expect([0, 1, 2].map((i) => shiftFor(i, 1, 1, 68))).toEqual([0, 0, 0])
  })
})
