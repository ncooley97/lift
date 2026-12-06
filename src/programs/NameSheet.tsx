import { useState, type FormEvent } from 'react'
import { Sheet } from '../components/Sheet'

/** A sheet asking for a name: New program, Rename, New workout. */
export function NameSheet({
  title,
  label,
  initial = '',
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string
  label: string
  initial?: string
  submitLabel: string
  onSubmit: (name: string) => void | Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const trimmed = name.trim()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!trimmed || busy) return
    setBusy(true)
    try {
      await onSubmit(trimmed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form className="section" onSubmit={submit}>
        <label className="field">
          <span>{label}</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoCapitalize="words"
            autoComplete="off"
            autoFocus
          />
        </label>
        <button type="submit" className="primary" disabled={!trimmed || busy}>
          {submitLabel}
        </button>
      </form>
    </Sheet>
  )
}
