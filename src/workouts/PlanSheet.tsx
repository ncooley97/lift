import { useState } from 'react'
import { Sheet } from '../components/Sheet'
import { Stepper } from '../components/Stepper'
import {
  formatTarget,
  movePlannedExercise,
  removePlannedExercise,
  updatePlannedExercise,
  type PlannedChange,
  type PlannedExercise,
  type TargetUnit,
} from '../data'

const units: { unit: TargetUnit; label: string }[] = [
  { unit: 'reps', label: 'Reps' },
  { unit: 'seconds', label: 'Seconds' },
  { unit: 'steps', label: 'Steps' },
]

/**
 * Edit one Planned Exercise: its target (sets, min, max, unit, per side),
 * setup cue, position, Swap and Remove. Changes save as they're made.
 */
export function PlanSheet({
  workoutId,
  planned,
  name,
  index,
  count,
  onSwap,
  onClose,
}: {
  workoutId: string
  planned: PlannedExercise
  name: string
  index: number
  count: number
  onSwap: () => void
  onClose: () => void
}) {
  const [cue, setCue] = useState(planned.setupCue ?? '')
  const [confirmRemove, setConfirmRemove] = useState(false)

  const change = (c: PlannedChange) => void updatePlannedExercise(workoutId, planned.id, c)
  const saveCue = () => {
    if (cue.trim() !== (planned.setupCue ?? '')) change({ setupCue: cue })
  }
  const close = () => {
    saveCue()
    onClose()
  }
  const remove = async () => {
    if (!confirmRemove) return setConfirmRemove(true)
    await removePlannedExercise(workoutId, planned.id)
    onClose()
  }

  return (
    <Sheet title={name} onClose={close}>
      <p className="plan-sheet-target" aria-label="Target">
        {formatTarget(planned)}
      </p>
      <div className="plan-steppers">
        <Stepper label="Sets" value={planned.sets} min={1} onChange={(v) => change({ sets: v ?? 1 })} />
        <Stepper label="Min" value={planned.min} min={1} onChange={(v) => change({ min: v ?? 1 })} />
        <Stepper label="Max" value={planned.max} min={planned.min} onChange={(v) => change({ max: v ?? planned.min })} />
      </div>
      <div className="segmented" role="group" aria-label="Unit">
        {units.map(({ unit, label }) => (
          <button key={unit} type="button" aria-pressed={planned.unit === unit} onClick={() => change({ unit })}>
            {label}
          </button>
        ))}
      </div>
      <label className="toggle">
        <input type="checkbox" checked={planned.perSide} onChange={(e) => change({ perSide: e.target.checked })} />
        <span>Per side</span>
      </label>
      <label className="field">
        <span>Setup cue</span>
        <input
          value={cue}
          onChange={(e) => setCue(e.target.value)}
          onBlur={saveCue}
          placeholder="e.g. bench ~45 deg"
          maxLength={120}
        />
      </label>
      <div className="sheet-actions">
        <button
          type="button"
          className="secondary"
          disabled={index === 0}
          onClick={() => void movePlannedExercise(workoutId, planned.id, index - 1)}
        >
          ↑ Move up
        </button>
        <button
          type="button"
          className="secondary"
          disabled={index >= count - 1}
          onClick={() => void movePlannedExercise(workoutId, planned.id, index + 1)}
        >
          ↓ Move down
        </button>
      </div>
      <div className="sheet-actions">
        <button
          type="button"
          className="secondary"
          onClick={() => {
            saveCue()
            onSwap()
          }}
        >
          Swap exercise
        </button>
        <button type="button" className="secondary" onClick={() => void remove()}>
          {confirmRemove ? 'Tap again to remove' : 'Remove'}
        </button>
      </div>
      <button type="button" className="primary" onClick={close}>
        Done
      </button>
    </Sheet>
  )
}
