/** Where a card sits on screen when a drag starts. */
export interface Slot {
  top: number
  height: number
}

/**
 * The index a dragged card drops at: the number of other cards whose middle
 * is above the dragged card's middle, after moving it by `dy` pixels.
 */
export function dropIndex(slots: readonly Slot[], from: number, dy: number): number {
  const dragged = slots[from]
  if (!dragged) return from
  const middle = dragged.top + dragged.height / 2 + dy
  let to = 0
  slots.forEach((s, i) => {
    if (i !== from && s.top + s.height / 2 < middle) to++
  })
  return to
}

/**
 * How far card `i` slides to make room while card `from` is dragged to `to`:
 * `step` is the dragged card's height plus the gap between cards.
 */
export function shiftFor(i: number, from: number, to: number, step: number): number {
  if (from < to && i > from && i <= to) return -step
  if (to < from && i >= to && i < from) return step
  return 0
}
