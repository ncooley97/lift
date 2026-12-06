import { useCallback, useRef, useState, type PointerEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Header } from '../screens/Header'
import { Sheet } from '../components/Sheet'
import { ConfirmSheet } from '../components/ConfirmSheet'
import {
  addNewWorkoutToProgram,
  addWorkoutToProgram,
  deleteProgram,
  duplicateProgram,
  getProgramOverview,
  listWorkoutsByName,
  moveWorkoutInProgram,
  removeWorkoutFromProgram,
  renameProgram,
  useLive,
  type Program,
} from '../data'
import { NameSheet } from './NameSheet'

type Open = 'menu' | 'rename' | 'delete' | 'add' | 'new-workout'

interface Drag {
  from: number
  to: number
  startY: number
  dy: number
  rowHeight: number
}

/** One Program: its rotation in order, with Next and Last done, reorder, add, remove. */
export function ProgramScreen() {
  const { id = '' } = useParams()
  const overview = useLive(async () => (await getProgramOverview(id)) ?? null, [id])
  const [open, setOpen] = useState<Open>()
  const [drag, setDrag] = useState<Drag>()
  const rows = useRef<(HTMLLIElement | null)[]>([])
  const navigate = useNavigate()
  const close = useCallback(() => setOpen(undefined), [])

  const back = (
    <Link to="/programs" className="header-button">
      ‹ Programs
    </Link>
  )

  if (overview === undefined) return null
  if (overview === null) {
    return (
      <>
        <Header title="Program" left={back} />
        <p className="empty">This program was deleted.</p>
      </>
    )
  }

  const { program, workouts, nextUp, lastDone } = overview
  const count = workouts.length

  const move = (from: number, to: number) => void moveWorkoutInProgram(program.id, from, to)

  const startDrag = (index: number) => (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const rowHeight = rows.current[index]?.getBoundingClientRect().height || 56
    setDrag({ from: index, to: index, startY: e.clientY, dy: 0, rowHeight })
  }
  const moveDrag = (e: PointerEvent<HTMLElement>) => {
    if (!drag) return
    const dy = e.clientY - drag.startY
    const to = Math.max(0, Math.min(count - 1, drag.from + Math.round(dy / drag.rowHeight)))
    setDrag({ ...drag, dy, to })
  }
  const endDrag = () => {
    if (drag && drag.to !== drag.from) move(drag.from, drag.to)
    setDrag(undefined)
  }

  /** How far a row shifts while another row is dragged past it. */
  const shift = (i: number): number => {
    if (!drag || i === drag.from) return drag?.dy ?? 0
    if (drag.from < i && i <= drag.to) return -drag.rowHeight
    if (drag.to <= i && i < drag.from) return drag.rowHeight
    return 0
  }

  return (
    <>
      <Header
        title={program.name}
        left={back}
        right={
          <button type="button" className="link-button menu-button" aria-label="Program menu" onClick={() => setOpen('menu')}>
            ⋯
          </button>
        }
      />

      {!count && <p className="empty">No workouts yet. Add the workouts of this rotation in the order you do them.</p>}
      <ol className="rotation-list" aria-label="Rotation">
        {workouts.map((w, i) => {
          const isNext = w.id === nextUp?.id
          const isLast = w.id === lastDone?.workoutId
          const dragging = drag?.from === i
          return (
            <li
              key={w.id}
              ref={(el) => {
                rows.current[i] = el
              }}
              className={dragging ? 'rotation-row dragging' : 'rotation-row'}
              style={drag ? { transform: `translateY(${shift(i)}px)` } : undefined}
            >
              <span
                className="drag-handle"
                aria-hidden="true"
                onPointerDown={startDrag(i)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={() => setDrag(undefined)}
              >
                ≡
              </span>
              <Link to={`/workouts/${w.id}`} className="rotation-name">
                <span className="row-title">{w.name}</span>
                {(isNext || isLast) && (
                  <span className="markers">
                    {isNext && <span className="marker next">Next</span>}
                    {isLast && <span className="marker">Last done</span>}
                  </span>
                )}
              </Link>
              <div className="rotation-actions">
                <button type="button" aria-label={`Move ${w.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${w.name} down`}
                  disabled={i === count - 1}
                  onClick={() => move(i, i + 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${w.name} from program`}
                  onClick={() => void removeWorkoutFromProgram(program.id, w.id)}
                >
                  ✕
                </button>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="page-actions">
        <button type="button" className="secondary" onClick={() => setOpen('add')}>
          + Add a workout
        </button>
      </div>

      {open === 'add' && (
        <AddWorkoutSheet
          program={program}
          onClose={close}
          onNew={() => setOpen('new-workout')}
        />
      )}
      {open === 'new-workout' && (
        <NameSheet
          title="New workout"
          label="Workout name"
          submitLabel="Create workout"
          onClose={close}
          onSubmit={async (name) => {
            const workout = await addNewWorkoutToProgram(program.id, name)
            navigate(`/workouts/${workout.id}`)
          }}
        />
      )}
      {open === 'menu' && (
        <Sheet title={program.name} onClose={close}>
          <div className="section">
            <button type="button" className="secondary" onClick={() => setOpen('rename')}>
              Rename
            </button>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                const copy = await duplicateProgram(program.id)
                close()
                navigate(`/programs/${copy.id}`)
              }}
            >
              Duplicate
            </button>
            <button type="button" className="secondary" onClick={() => setOpen('delete')}>
              Delete
            </button>
          </div>
        </Sheet>
      )}
      {open === 'rename' && (
        <NameSheet
          title="Rename program"
          label="Program name"
          initial={program.name}
          submitLabel="Rename"
          onClose={close}
          onSubmit={async (name) => {
            await renameProgram(program.id, name)
            close()
          }}
        />
      )}
      {open === 'delete' && (
        <ConfirmSheet
          title={`Delete ${program.name}?`}
          message="Its workouts and session history are kept."
          confirmLabel="Delete program"
          onClose={close}
          onConfirm={async () => {
            await deleteProgram(program.id)
            navigate('/programs', { replace: true })
          }}
        />
      )}
    </>
  )
}

/** Pick one of the lifter's Workouts to append, or make a new one. */
function AddWorkoutSheet({ program, onClose, onNew }: { program: Program; onClose: () => void; onNew: () => void }) {
  const workouts = useLive(listWorkoutsByName)
  const inProgram = new Set(program.workoutIds)
  return (
    <Sheet title="Add a workout" onClose={onClose} tall>
      <button type="button" className="primary" onClick={onNew}>
        + New workout
      </button>
      <ul className="list picker-list" aria-label="Your workouts">
        {workouts?.map((w) => {
          const added = inProgram.has(w.id)
          return (
            <li key={w.id}>
              <button
                type="button"
                className="row"
                disabled={added}
                onClick={async () => {
                  await addWorkoutToProgram(program.id, w.id)
                  onClose()
                }}
              >
                <div className="row-title">{w.name}</div>
                <div className="row-sub">
                  {added ? 'Already in this program' : `${w.plannedExercises.length} exercises`}
                </div>
              </button>
            </li>
          )
        })}
        {workouts && !workouts.length && <li className="empty">No workouts yet. Make a new one.</li>}
      </ul>
    </Sheet>
  )
}
