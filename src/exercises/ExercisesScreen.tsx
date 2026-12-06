import { useCallback, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Header } from '../screens/Header'
import { Sheet } from '../components/Sheet'
import { exerciseUsage, listExercises, type Exercise } from '../data'
import { nearDuplicatePairs } from './matching'
import { ExercisePicker, usageLabel } from './ExercisePicker'
import { ExerciseSheet } from './ExerciseSheet'

type Open = { kind: 'new' } | { kind: 'edit'; id: string; existing?: boolean }

/** Exercises tab: every Exercise with where it's used, near-duplicates in yellow. */
export function ExercisesScreen() {
  const exercises = useLiveQuery(listExercises)
  const usage = useLiveQuery(exerciseUsage)
  const [open, setOpen] = useState<Open>()
  const close = useCallback(() => setOpen(undefined), [])

  const lookalikes = useMemo(() => {
    const map = new Map<string, Exercise[]>()
    for (const [a, b] of nearDuplicatePairs(exercises ?? [])) {
      map.set(a.id, [...(map.get(a.id) ?? []), b])
      map.set(b.id, [...(map.get(b.id) ?? []), a])
    }
    return map
  }, [exercises])

  const editing = open?.kind === 'edit' ? exercises?.find((e) => e.id === open.id) : undefined

  return (
    <>
      <Header title="Exercises" />
      <div className="list-actions">
        <button type="button" className="primary" onClick={() => setOpen({ kind: 'new' })}>
          + New exercise
        </button>
      </div>
      {exercises && !exercises.length && (
        <p className="empty">Your exercises show here. Add one, or add them while building a workout.</p>
      )}
      <ul className="list" aria-label="Exercises">
        {exercises?.map((e) => {
          const like = lookalikes.get(e.id)
          return (
            <li key={e.id}>
              <button type="button" className={like ? 'row warn' : 'row'} onClick={() => setOpen({ kind: 'edit', id: e.id })}>
                <div className="row-title">{e.name}</div>
                <div className="row-sub">
                  {usageLabel(usage?.get(e.id))}
                  {like && (
                    <>
                      {' · '}
                      <b>Looks like {like.map((o) => o.name).join(', ')}</b>
                    </>
                  )}
                </div>
              </button>
            </li>
          )
        })}
      </ul>

      {open?.kind === 'new' && (
        <Sheet title="New exercise" onClose={close} tall>
          <ExercisePicker
            onPick={(exercise, created) => setOpen(created ? undefined : { kind: 'edit', id: exercise.id, existing: true })}
          />
        </Sheet>
      )}
      {editing && (
        <ExerciseSheet
          key={editing.id}
          exercise={editing}
          usage={usage?.get(editing.id)}
          lookalikes={lookalikes.get(editing.id) ?? []}
          alreadyExisted={open?.kind === 'edit' && open.existing}
          onClose={close}
        />
      )}
    </>
  )
}
