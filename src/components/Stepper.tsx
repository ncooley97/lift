/**
 * A number with − and + buttons. `step` is what the buttons add or remove;
 * typing allows any value (decimals when `decimals` is set). Empty input
 * gives undefined when `allowEmpty`, e.g. weight where empty means BW.
 */
export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  decimals = false,
  allowEmpty = false,
  placeholder,
}: {
  label: string
  value: number | undefined
  onChange: (value: number | undefined) => void
  step?: number
  min?: number
  max?: number
  decimals?: boolean
  allowEmpty?: boolean
  placeholder?: string
}) {
  const clamp = (n: number) => {
    let v = Math.max(min, n)
    if (max !== undefined) v = Math.min(max, v)
    return decimals ? Math.round(v * 100) / 100 : Math.round(v)
  }
  const bump = (delta: number) => onChange(clamp((value ?? 0) + delta))

  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <div className="stepper-row">
        <button type="button" aria-label={`Less ${label.toLowerCase()}`} onClick={() => bump(-step)}>
          −
        </button>
        <input
          aria-label={label}
          inputMode={decimals ? 'decimal' : 'numeric'}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(e) => {
            const raw = e.target.value.trim()
            if (raw === '') {
              onChange(allowEmpty ? undefined : min)
              return
            }
            const n = Number(raw)
            if (!Number.isNaN(n)) onChange(clamp(n))
          }}
        />
        <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => bump(step)}>
          +
        </button>
      </div>
    </div>
  )
}
