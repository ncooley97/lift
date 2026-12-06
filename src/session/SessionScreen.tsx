import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Header } from '../screens/Header'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { discardSession, getSession, lastTimeByExercise, saveSession, useLive, type Session } from '../data'
import {
  allDone,
  clearSet,
  emptySetCount,
  finishSession,
  formatElapsed,
  isLogged,
  logSet,
  nextCell,
  type Cell,
  type SetValues,
} from './ops'
import { SessionRow } from './SessionRow'
import { SetSheet } from './SetSheet'
import { SessionSummary } from './SessionSummary'
import { useNow } from './useNow'
import { useExerciseControls } from './ExerciseControls'
import { canRemoveSet, removeSet } from './exerciseOps'
import { useRestTimer } from './useRestTimer'
import { RestBar } from './RestBar'
import { RestSheets } from './RestSheets'

type Open = { kind: 'set'; at: Cell } | { kind: 'cancel' } | { kind: 'finish' }

/**
 * /session/:id: the spreadsheet grid. Works on a Session whatever its status:
 * in progress it has Cancel and Finish; finished, it is being edited (from
 * History, or Edit this session after Finish) and has Done instead, staying
 * finished. Every change is saved as it happens.
 */
export function SessionScreen({
  onSetLogged,
}: {
  /** Called after a set goes from unlogged to logged (not on edits). Hook for the rest timer (#19). */
  onSetLogged?: (session: Session, at: Cell) => void
}) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  // Opened from History (#20): Done goes back there instead of to the summary.
  const fromHistory = !!(useLocation().state as { returnTo?: string } | null)?.returnTo
  const session = useLive(async () => (await getSession(id)) ?? null, [id])
  const lastTime = useLive(async () => {
    const s = await getSession(id)
    return s ? lastTimeByExercise(s) : new Map()
  }, [id])
  const [view, setView] = useState<'grid' | 'summary'>('grid')
  const [open, setOpen] = useState<Open>()
  const finished = session?.status === 'finished'
  const now = useNow(1000, !!session && !finished)
  const controls = useExerciseControls(session, lastTime)
  const rest = useRestTimer(session) // #19

  if (session === undefined) return null
  if (session === null) {
    return (
      <>
        <Header title="Session" />
        <p className="empty">
          This session was discarded or isn’t on this phone. <Link to="/">Back to Today</Link>
        </p>
      </>
    )
  }

  if (view === 'summary') {
    return (
      <>
        <Header title="Session finished" />
        <SessionSummary session={session} onEdit={() => setView('grid')} onDone={() => navigate('/')} />
      </>
    )
  }

  const close = () => setOpen(undefined)
  const last = (x: number) => lastTime?.get(session.exercises[x].exerciseId)?.sets

  const log = async (at: Cell, values: SetValues) => {
    const wasLogged = isLogged(session.exercises[at.exercise].sets[at.set])
    const next = logSet(session, at, values, Date.now())
    close()
    await saveSession(next)
    if (!wasLogged) {
      onSetLogged?.(next, at)
      rest.setLogged(next)
    }
  }
  const clear = async (at: Cell) => {
    close()
    await saveSession(clearSet(session, at))
  }
  const finish = async () => {
    close()
    rest.clear()
    await saveSession(finishSession(session, Date.now()))
    setView('summary')
  }
  const cancel = async () => {
    close()
    rest.clear()
    navigate('/')
    await discardSession(session.id)
  }

  const ready = allDone(session)
  const next = nextCell(session)
  const columns = Math.max(1, ...session.exercises.map((e) => e.sets.length))
  const elapsed = (finished ? (session.finishedAt ?? now) : now) - session.startedAt
  const editing = open?.kind === 'set' ? open.at : undefined

  return (
    <>
      <header className="header session-header">
        <div className="header-side">
          {!finished && (
            <button type="button" className="link-button muted-button" onClick={() => setOpen({ kind: 'cancel' })}>
              Cancel
            </button>
          )}
        </div>
        <div className="session-title">
          <h1>{session.workoutName}</h1>
          <span className="session-elapsed" aria-label="Elapsed time">
            {finished ? `Finished · ${formatElapsed(elapsed)}` : formatElapsed(elapsed)}
          </span>
        </div>
        <div className="header-side header-right">
          {finished ? (
            <button type="button" className="session-action ready" onClick={() => (fromHistory ? navigate(-1) : setView('summary'))}>
              Done
            </button>
          ) : (
            <button
              type="button"
              className={ready ? 'session-action ready' : 'session-action'}
              onClick={() => (ready ? finish() : setOpen({ kind: 'finish' }))}
            >
              Finish
            </button>
          )}
        </div>
        <RestBar state={rest.state} onOpen={() => rest.setSheetOpen(true)} />
      </header>

      <div className="grid-scroll">
        <table className="grid" aria-label="Sets">
          <thead>
            <tr>
              <th scope="col" className="grid-ex">
                Exercise
              </th>
              {Array.from({ length: columns }, (_, i) => (
                <th scope="col" key={i}>
                  Set {i + 1}
                </th>
              ))}
              <th className="grid-end" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {session.exercises.map((e, x) => (
              <SessionRow
                key={`${e.plannedExerciseId}-${x}`}
                exercise={e}
                columns={columns}
                last={last(x)}
                next={next?.exercise === x ? next.set : undefined}
                onCell={(set) => setOpen({ kind: 'set', at: { exercise: x, set } })}
                end={controls.rowEnd(x)}
                lastNote={controls.lastNote(x)}
              />
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted grid-hint">
        Faint numbers are last time. Tap a cell to log it; the red box is your next set.
      </p>

      {editing && session.exercises[editing.exercise]?.sets[editing.set] && (
        <SetSheet
          key={`${editing.exercise}-${editing.set}`}
          exercise={session.exercises[editing.exercise]}
          set={editing.set}
          last={last(editing.exercise)}
          onLog={(values) => log(editing, values)}
          onClear={() => clear(editing)}
          onRemove={
            canRemoveSet(session, editing)
              ? async () => {
                  close()
                  await saveSession(removeSet(session, editing))
                }
              : undefined
          }
          onClose={close}
        />
      )}
      {controls.sheets}
      <RestSheets rest={rest} />
      {open?.kind === 'cancel' && (
        <ConfirmSheet
          title="Cancel this session?"
          message="Everything logged in it is thrown away. Finish instead to keep it."
          confirmLabel="Discard session"
          cancelLabel="Keep going"
          onConfirm={cancel}
          onClose={close}
        />
      )}
      {open?.kind === 'finish' && (
        <ConfirmSheet
          title="Finish session?"
          message={`${emptySetCount(session)} planned ${emptySetCount(session) === 1 ? 'set is' : 'sets are'} still empty. ${emptySetCount(session) === 1 ? 'It' : 'They'} will be left out.`}
          confirmLabel="Finish"
          cancelLabel="Not yet"
          onConfirm={finish}
          onClose={close}
        />
      )}
    </>
  )
}
