import { useRef, useState, type PointerEvent } from 'react'
import { formatTarget, movePlannedExercise, type PlannedExercise, type Workout } from '../data'
import { dropIndex, shiftFor, type Slot } from './reorder'

interface Drag {
  from: number
  pointerId: number
  y0: number
  dy: number
  slots: Slot[]
  step: number
}

/**
 * A Workout's Planned Exercises as cards: name, setup cue underneath, target
 * on the right. Tap a card to edit it; drag the ⋮⋮ handle to reorder (pointer
 * events, so touch works; the edit sheet's Move up/down is the fallback).
 */
export function PlannedCards({
  workout,
  names,
  onOpen,
}: {
  workout: Workout
  names: ReadonlyMap<string, string>
  onOpen: (planned: PlannedExercise) => void
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const [drag, setDrag] = useState<Drag>()
  // The dropped order, shown until the saved Workout comes back from the store.
  const [pending, setPending] = useState<{ basedOn: number; items: PlannedExercise[] }>()
  const items = pending?.basedOn === workout.updatedAt ? pending.items : workout.plannedExercises

  const to = drag ? dropIndex(drag.slots, drag.from, drag.dy) : -1

  const start = (e: PointerEvent<HTMLElement>, from: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const list = listRef.current
    if (!list || items.length < 2) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const slots = [...list.children].map((el) => {
      const r = el.getBoundingClientRect()
      return { top: r.top, height: r.height }
    })
    const gap = slots[1].top - slots[0].top - slots[0].height
    setDrag({ from, pointerId: e.pointerId, y0: e.clientY, dy: 0, slots, step: slots[from].height + Math.max(0, gap) })
  }

  const move = (e: PointerEvent<HTMLElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return
    setDrag({ ...drag, dy: e.clientY - drag.y0 })
  }

  const end = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    if (!drag || e.pointerId !== drag.pointerId) return
    const target = dropIndex(drag.slots, drag.from, e.clientY - drag.y0)
    setDrag(undefined)
    if (cancelled || target === drag.from) return
    const moved = items[drag.from]
    const next = [...items]
    next.splice(drag.from, 1)
    next.splice(target, 0, moved)
    setPending({ basedOn: workout.updatedAt, items: next })
    void movePlannedExercise(workout.id, moved.id, target)
  }

  if (!items.length) return <p className="empty">No exercises yet. Add the first one below.</p>

  return (
    <ul className="cards plan-cards" ref={listRef} aria-label="Exercises in this workout">
      {items.map((p, i) => {
        const dragging = drag?.from === i
        const offset = drag ? (dragging ? drag.dy : shiftFor(i, drag.from, to, drag.step)) : 0
        return (
          <li
            key={p.id}
            className={dragging ? 'plan-card dragging' : drag ? 'plan-card shifting' : 'plan-card'}
            style={offset ? { transform: `translateY(${offset}px)` } : undefined}
          >
            <span
              className="drag-handle"
              aria-hidden="true"
              title="Drag to reorder"
              data-testid="drag-handle"
              onPointerDown={(e) => start(e, i)}
              onPointerMove={move}
              onPointerUp={(e) => end(e, false)}
              onPointerCancel={(e) => end(e, true)}
            >
              ⋮⋮
            </span>
            <button type="button" className="plan-body" onClick={() => onOpen(p)}>
              <span className="plan-text">
                <span className="plan-name">{names.get(p.exerciseId) ?? 'Exercise'}</span>
                {p.setupCue && <span className="plan-cue">{p.setupCue}</span>}
              </span>
              <span className="plan-target">{formatTarget(p)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
