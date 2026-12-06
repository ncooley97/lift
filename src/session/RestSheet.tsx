import { Sheet } from '../components/Sheet'
import { formatRest } from './restTimer'

/** The running timer up close: big countdown, −15 s, +30 s, Keep resting, Skip rest. */
export function RestSheet({
  remainingMs,
  onAdjust,
  onSkip,
  onClose,
}: {
  remainingMs: number
  onAdjust: (deltaSeconds: number) => void
  onSkip: () => void
  onClose: () => void
}) {
  return (
    <Sheet title="Rest timer" onClose={onClose}>
      <div className="rest-big" aria-label="Rest left">
        {formatRest(remainingMs)}
      </div>
      <div className="sheet-actions">
        <button type="button" className="secondary" onClick={() => onAdjust(-15)}>
          −15 s
        </button>
        <button type="button" className="secondary" onClick={() => onAdjust(30)}>
          +30 s
        </button>
      </div>
      <div className="sheet-actions">
        <button type="button" className="secondary" onClick={onClose}>
          Keep resting
        </button>
        <button type="button" className="primary" onClick={onSkip}>
          Skip rest
        </button>
      </div>
    </Sheet>
  )
}
