import type { ReactNode } from 'react'
import { formatSet, formatTarget, formatWeight, type LoggedSet, type SessionExercise } from '../data'
import { belowTarget, isLogged, lastTimeSet } from './ops'

/**
 * One grid row: a Planned Exercise of the Session with a cell per set.
 * Name, target and setup cue are pinned left; `end` fills the last column
 * (room for "+" add set and the per-exercise menu, #18).
 */
export function SessionRow({
  exercise,
  columns,
  last,
  next,
  onCell,
  end,
  lastNote,
}: {
  exercise: SessionExercise
  /** Set columns in the grid: pads rows with fewer sets. */
  columns: number
  /** Last time's logged sets of this Exercise, shown faintly in unlogged cells. */
  last?: LoggedSet[]
  /** Index of the next set if it is in this row. */
  next?: number
  onCell: (set: number) => void
  end?: ReactNode
  /** Last time's Note, shown faintly under the name while this Session's note is empty (#18). */
  lastNote?: string
}) {
  const name = exercise.exerciseName
  return (
    <tr className={exercise.skipped ? 'grid-row skipped' : 'grid-row'}>
      <th scope="row" className="grid-ex">
        <span className="grid-ex-name">{name}</span>
        <span className="grid-ex-target">{formatTarget(exercise.target)}</span>
        {exercise.setupCue && <span className="grid-ex-cue">{exercise.setupCue}</span>}
        {exercise.note ? (
          <span className="grid-ex-note">{exercise.note}</span>
        ) : (
          lastNote && <span className="grid-ex-note last" aria-label={`Last time's note: ${lastNote}`}>{lastNote}</span>
        )}
      </th>
      {Array.from({ length: columns }, (_, i) => {
        const set = exercise.sets[i]
        if (!set) return <td key={i} />
        const logged = isLogged(set)
        const shown = logged ? set : lastTimeSet(last, i)
        const classes = ['cell']
        if (logged) classes.push('logged')
        if (logged && belowTarget(set, exercise.target)) classes.push('low')
        if (!logged) classes.push('ghost')
        if (next === i) classes.push('next')
        const label = logged
          ? `${name} set ${i + 1}, logged ${formatSet(set)}`
          : `${name} set ${i + 1}${shown ? `, last time ${formatSet(shown)}` : ''}`
        return (
          <td key={i}>
            <button type="button" className={classes.join(' ')} aria-label={label} onClick={() => onCell(i)}>
              {shown ? (
                <>
                  <span className="cell-w">{formatWeight(shown.weight)}</span>
                  <span className="cell-r">× {shown.reps}</span>
                </>
              ) : (
                <span className="cell-r">—</span>
              )}
            </button>
          </td>
        )
      })}
      <td className="grid-end">{end}</td>
    </tr>
  )
}
