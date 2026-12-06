import type { ReactNode } from 'react'
import { Sheet } from './Sheet'

/** A yes/no confirmation in a bottom sheet. */
export function ConfirmSheet({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Keep',
  onConfirm,
  onClose,
}: {
  title: string
  message?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {message && <p className="sheet-message">{message}</p>}
      <div className="sheet-actions">
        <button type="button" className="secondary" onClick={onClose}>
          {cancelLabel}
        </button>
        <button type="button" className="primary" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}
