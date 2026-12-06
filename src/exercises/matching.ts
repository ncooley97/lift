// Exercise name matching (issue #14). Pure functions, no storage.
//
// Two names are the *same* Exercise when they normalise to the same key:
// case, punctuation, plurals and word order are ignored, and DB/dumbbell,
// BB/barbell and RDL/Romanian deadlift count as one word. Names that only
// look alike get a fuzzy *similarity* score, cut when their equipment differs.

const ALIASES: [RegExp, string][] = [
  [/\bdbs?\b/g, 'dumbbell'],
  [/\bbbs?\b/g, 'barbell'],
  [/\brdls?\b/g, 'romanian deadlift'],
]

const EQUIPMENT = ['barbell', 'dumbbell', 'cable', 'band', 'machine', 'kettlebell', 'smith']

/** Similarity at or above this is a near-duplicate: warn on add, offer Merge. */
export const NEAR_MATCH = 0.8

/** Equipment that differs is a different movement, so its score is cut to this share. */
const EQUIPMENT_PENALTY = 0.6

function singular(word: string): string {
  if (word.endsWith('sses')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

function words(name: string): string[] {
  let s = name.toLowerCase()
  for (const [pattern, full] of ALIASES) s = s.replace(pattern, full)
  return s
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map(singular)
}

/** The key two same-name Exercises share. Empty for a name with no words. */
export function nameKey(name: string): string {
  return words(name).sort().join(' ')
}

export function isSameName(a: string, b: string): boolean {
  const key = nameKey(a)
  return key !== '' && key === nameKey(b)
}

function levenshtein(a: string, b: string): number {
  if (!a.length || !b.length) return a.length || b.length
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

/**
 * How alike two names are, 0 to 1 (1 = same name). The better of an edit
 * distance ratio over the normalised keys and the share of words in common,
 * cut when the equipment words differ.
 */
export function similarity(a: string, b: string): number {
  const x = nameKey(a)
  const y = nameKey(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const edit = 1 - levenshtein(x, y) / Math.max(x.length, y.length)
  const wa = new Set(x.split(' '))
  const wb = new Set(y.split(' '))
  const shared = [...wa].filter((w) => wb.has(w)).length
  const overlap = shared / new Set([...wa, ...wb]).size
  const gear = (ws: Set<string>) => EQUIPMENT.filter((e) => ws.has(e)).join()
  const penalty = gear(wa) === gear(wb) ? 1 : EQUIPMENT_PENALTY
  return Math.max(edit, overlap) * penalty
}

interface Named {
  name: string
}

export type NameMatch<T extends Named> =
  | { kind: 'same'; exercise: T }
  | { kind: 'near'; exercise: T; score: number }
  | { kind: 'new' }

/**
 * What a typed name means against a lifter's Exercises: an existing one
 * (same name), a probable near-duplicate (the closest one), or new.
 */
export function matchName<T extends Named>(name: string, exercises: readonly T[]): NameMatch<T> {
  if (!nameKey(name)) return { kind: 'new' }
  const same = exercises.find((e) => isSameName(e.name, name))
  if (same) return { kind: 'same', exercise: same }
  let best: { exercise: T; score: number } | undefined
  for (const exercise of exercises) {
    const score = similarity(exercise.name, name)
    if (score >= NEAR_MATCH && (!best || score > best.score)) best = { exercise, score }
  }
  return best ? { kind: 'near', ...best } : { kind: 'new' }
}

/** Every pair of Exercises that look like near-duplicates, closest first. */
export function nearDuplicatePairs<T extends Named>(exercises: readonly T[]): [T, T, number][] {
  const pairs: [T, T, number][] = []
  for (let i = 0; i < exercises.length; i++) {
    for (let j = i + 1; j < exercises.length; j++) {
      const score = similarity(exercises[i].name, exercises[j].name)
      if (score >= NEAR_MATCH) pairs.push([exercises[i], exercises[j], score])
    }
  }
  return pairs.sort((a, b) => b[2] - a[2])
}
