import { useEffect, type ReactNode } from 'react'

/** A slide-up bottom sheet over a dimmed screen. Tap outside or Escape closes it. */
export function Sheet({
  title,
  onClose,
  tall,
  children,
}: {
  title: string
  onClose: () => void
  /** Full height, for sheets with a list to scroll such as the exercise picker. */
  tall?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="scrim" onClick={onClose}>
      <div className={tall ? 'sheet tall' : 'sheet'} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="link-button" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
