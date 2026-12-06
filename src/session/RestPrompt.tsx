import { Sheet } from '../components/Sheet'
import { formatRest, REST_PRESETS } from './restTimer'

/** "Set logged. Rest?": pick a preset to start the timer, or No timer. */
export function RestPrompt({
  preset,
  onStart,
  onClose,
}: {
  /** The last used preset (seconds), outlined. */
  preset: number
  onStart: (seconds: number) => void
  onClose: () => void
}) {
  return (
    <Sheet title="Set logged. Rest?" onClose={onClose}>
      <p className="sheet-message">Pick a rest time. It counts down at the top of the screen.</p>
      <div className="rest-presets">
        {REST_PRESETS.map((s) => (
          <button
            key={s}
            type="button"
            className={s === preset ? 'rest-preset last' : 'rest-preset'}
            aria-label={s === preset ? `${formatRest(s * 1000)}, last used` : formatRest(s * 1000)}
            onClick={() => onStart(s)}
          >
            {formatRest(s * 1000)}
            {s === preset && <small>last used</small>}
          </button>
        ))}
      </div>
      <button type="button" className="secondary" onClick={onClose}>
        No timer
      </button>
    </Sheet>
  )
}
