// The data module: the only way screens read and write the on-device store.
export type * from './types'
export { newId, listRecords, getRecord, saveRecord, deleteRecord, type Draft } from './records'
export { getMeta, setMeta, requestPersistentStorage } from './meta'
export { getProfile, saveProfileName, getSignedInEmail, setSignedInEmail } from './profile'
export {
  listExercises,
  exerciseUsage,
  usageOf,
  addExercise,
  renameExercise,
  deleteExercise,
  mergeExercises,
  type ExerciseUsage,
  type AddExerciseResult,
  type RenameResult,
} from './exercises'
