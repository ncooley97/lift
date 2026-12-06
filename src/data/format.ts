import type { LoggedSet, Target } from './types'

const unitSuffix = { reps: '', seconds: ' s', steps: ' steps' } as const

/** A target as cards show it: `4 × 4–6`, `3 × 45 s`, `3 × 10 /side`. */
export function formatTarget(t: Target): string {
  const range = t.min === t.max ? `${t.min}` : `${t.min}–${t.max}`
  return `${t.sets} × ${range}${unitSuffix[t.unit]}${t.perSide ? ' /side' : ''}`
}

/** A weight in lb, or BW when empty. Drops a trailing .0. */
export function formatWeight(weight: number | undefined): string {
  return weight === undefined ? 'BW' : `${Number(weight.toFixed(2))}`
}

/** A logged set as cells show it: `135 × 5`, `BW × 12`. Empty string if not logged. */
export function formatSet(set: LoggedSet | undefined): string {
  if (!set || set.reps === undefined) return ''
  return `${formatWeight(set.weight)} × ${set.reps}`
}
