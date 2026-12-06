// Sync between this device and the Worker (ADR 0001). See engine.ts for one
// run and controller.ts for when runs happen.
import type { Restore } from '../auth/lifter'
import { syncSoon } from './controller'
import { isLocalStoreEmpty } from './engine'

export { startAutoSync, syncNow, useSyncStatus, type SyncStatus } from './controller'
export { SyncSection } from './SyncSection'

/**
 * A new device (nothing stored yet) pulls everything before showing Today or
 * the name screen, so a returning lifter's Profile comes down. Signed out,
 * offline or failing, the app opens as usual.
 */
export const newDeviceRestore: Restore = {
  needed: isLocalStoreEmpty,
  run: syncSoon,
}
