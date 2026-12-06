import { RestPrompt } from './RestPrompt'
import { RestSheet } from './RestSheet'
import type { RestControls } from './useRestTimer'

/** The rest timer's sheets: the "Rest?" prompt and the running timer's controls. */
export function RestSheets({ rest }: { rest: RestControls }) {
  return (
    <>
      {rest.asking && <RestPrompt preset={rest.preset} onStart={rest.start} onClose={rest.dismiss} />}
      {rest.sheetOpen && rest.state.kind === 'resting' && (
        <RestSheet
          remainingMs={rest.state.remainingMs}
          onAdjust={rest.adjust}
          onSkip={rest.clear}
          onClose={() => rest.setSheetOpen(false)}
        />
      )}
    </>
  )
}
