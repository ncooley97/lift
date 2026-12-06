import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addExercise, exerciseUsage, listExercises, type Exercise, type ExerciseUsage } from '../data'
import { matchName, nameKey, similarity } from './matching'

/** "In D1 Crunch, D2 Home" or "Not in any workout". */
export function usageLabel(usage: ExerciseUsage | undefined): string {
  if (!usage?.workouts.length) return 'Not in any workout'
  return `In ${usage.workouts.map((w) => w.name).join(', ')}`
}

function relevance(exercise: Exercise, query: string): number {
  const name = exercise.name.toLowerCase()
  const q = query.trim().toLowerCase()
  if (name.includes(q)) return 0.95
  const key = nameKey(query)
  if (key && nameKey(exercise.name).includes(key)) return 0.9
  return similarity(exercise.name, query)
}

/**
 * Search the lifter's Exercises, or type a new name and create it through
 * the near-duplicate guard: a same-name match is the existing Exercise, a near
 * match warns "Looks like X" and needs a second tap. Used by the Exercises
 * tab and the workout builder's Add exercise and Swap sheets.
 */
export function ExercisePicker({
  onPick,
  marked,
}: {
  /** Called with the chosen Exercise; `created` is true when it was just made. */
  onPick: (exercise: Exercise, created: boolean) => void
  /** Exercises to mark with a dot, such as those already in the workout. */
  marked?: ReadonlySet<string>
}) {
  const exercises = useLiveQuery(listExercises)
  const usage = useLiveQuery(exerciseUsage)
  const [query, setQuery] = useState('')
  const [nearArmed, setNearArmed] = useState(false)
  const [busy, setBusy] = useState(false)

  const typed = query.trim()
  const match = useMemo(() => (typed && exercises ? matchName(typed, exercises) : undefined), [typed, exercises])
  const rows = useMemo(() => {
    if (!exercises) return []
    if (!typed) return exercises
    return exercises
      .map((e) => [relevance(e, typed), e] as const)
      .filter(([score]) => score >= 0.5)
      .sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name))
      .map(([, e]) => e)
  }, [exercises, typed])

  const create = async () => {
    if (!typed || busy) return
    setBusy(true)
    try {
      const result = await addExercise(typed, { anyway: nearArmed })
      if (result.kind === 'near') setNearArmed(true)
      else onPick(result.exercise, result.kind === 'created')
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (match?.kind === 'same') onPick(match.exercise, false)
    else void create()
  }

  const near = match?.kind === 'near' && nearArmed ? match.exercise : undefined

  return (
    <form className="picker" onSubmit={submit}>
      <input
        className="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setNearArmed(false)
        }}
        placeholder="Search or type a new name"
        aria-label="Exercise name"
        autoComplete="off"
        autoCapitalize="words"
        autoFocus
        maxLength={80}
      />

      {typed && match?.kind === 'same' && (
        <button type="submit" className="secondary">
          Open “{match.exercise.name}”
        </button>
      )}
      {typed && match?.kind !== 'same' && (
        <>
          {near && (
            <div className="warning" role="alert">
              Looks like <b>{near.name}</b>. A twin would split its history in two.{' '}
              <button type="button" className="link-button" onClick={() => onPick(near, false)}>
                Use {near.name}
              </button>
            </div>
          )}
          <button type="submit" className="primary" disabled={busy}>
            {near ? `Create “${typed}” anyway` : `Create “${typed}”`}
          </button>
        </>
      )}

      {exercises && (
        <ul className="list picker-list">
          {rows.map((e) => (
            <li key={e.id}>
              <button type="button" className="row" onClick={() => onPick(e, false)}>
                <div className="row-title">
                  {marked?.has(e.id) && <span aria-label="already added">• </span>}
                  {e.name}
                </div>
                <div className="row-sub">
                  {match?.kind === 'same' && match.exercise.id === e.id && 'Already in your list · '}
                  {usageLabel(usage?.get(e.id))}
                </div>
              </button>
            </li>
          ))}
          {!rows.length && !typed && <li className="empty">No exercises yet. Type a name to add one.</li>}
        </ul>
      )}
    </form>
  )
}
