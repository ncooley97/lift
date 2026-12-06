import { useCallback, useEffect, useRef, useState } from 'react'
import { getMeta, setMeta, useLive, type Session } from '../data'
import { allDone } from './ops'
import { useNow } from './useNow'
import {
  adjustRest,
  DEFAULT_REST_SECONDS,
  REST_PRESET_KEY,
  REST_TIMER_KEY,
  restState,
  startRest,
  timerFor,
  type RestState,
  type RestTimer,
} from './restTimer'

export interface RestControls {
  state: RestState
  /** The last used preset (seconds), outlined in the prompt. */
  preset: number
  /** The "Set logged. Rest?" prompt is open. */
  asking: boolean
  /** Call after a set went from unlogged to logged; asks unless the Session is all done. */
  setLogged: (session: Session) => void
  start: (seconds: number) => void
  dismiss: () => void
  adjust: (deltaSeconds: number) => void
  /** Ends the timer (Skip rest, Finish, Cancel). */
  clear: () => void
  /** The rest sheet (big countdown) is open; only while resting. */
  sheetOpen: boolean
  setSheetOpen: (open: boolean) => void
}

/**
 * The rest timer for one Session, kept in local-only meta as an end
 * timestamp so it survives the phone sleeping or the app reopening. Shows
 * nothing for a finished Session.
 */
export function useRestTimer(session: Session | null | undefined): RestControls {
  const stored = useLive(() => getMeta<RestTimer | null>(REST_TIMER_KEY), [])
  const preset = useLive(() => getMeta<number>(REST_PRESET_KEY), []) ?? DEFAULT_REST_SECONDS
  const [asking, setAsking] = useState(false)
  const [sheet, setSheetOpen] = useState(false)
  const timer = timerFor(stored, session)
  const now = useNow(250, !!timer)
  const state = restState(timer, now)
  const sessionId = session?.id

  // Vibrate when a countdown this screen watched reaches zero.
  const prev = useRef(state.kind)
  useEffect(() => {
    if (prev.current === 'resting' && state.kind === 'over') {
      try {
        navigator.vibrate?.([200, 100, 200])
      } catch {
        // Some browsers throw instead of ignoring it.
      }
    }
    prev.current = state.kind
  }, [state.kind])

  // Forget a timer that has run its course.
  const expired = !!timer && state.kind === 'none'
  useEffect(() => {
    if (expired) void setMeta(REST_TIMER_KEY, null)
  }, [expired])

  const setLogged = useCallback((s: Session) => {
    if (s.status === 'in_progress' && !allDone(s)) setAsking(true)
  }, [])
  const start = useCallback(
    (seconds: number) => {
      setAsking(false)
      setSheetOpen(false)
      if (!sessionId) return
      void setMeta(REST_PRESET_KEY, seconds)
      void setMeta(REST_TIMER_KEY, startRest(sessionId, seconds, Date.now()))
    },
    [sessionId],
  )
  const dismiss = useCallback(() => setAsking(false), [])
  const adjust = useCallback(
    (deltaSeconds: number) => {
      if (timer) void setMeta(REST_TIMER_KEY, adjustRest(timer, deltaSeconds, Date.now()))
    },
    [timer],
  )
  const clear = useCallback(() => {
    setAsking(false)
    setSheetOpen(false)
    void setMeta(REST_TIMER_KEY, null)
  }, [])

  return {
    state,
    preset,
    asking,
    setLogged,
    start,
    dismiss,
    adjust,
    clear,
    sheetOpen: sheet && state.kind === 'resting',
    setSheetOpen,
  }
}
