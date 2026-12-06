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
export { useLive } from './live'
export { formatTarget, formatSet, formatWeight } from './format'
export { getInProgressSession, startSession } from './sessions'
export {
  DEFAULT_TARGET,
  listWorkouts,
  getWorkout,
  createWorkout,
  duplicateWorkout,
  deleteWorkout,
  renameWorkout,
  applyChange,
  addPlannedExercise,
  updatePlannedExercise,
  swapExercise,
  moveItem,
  movePlannedExercise,
  removePlannedExercise,
  type PlannedChange,
} from './workouts'
export {
  listProgramOverviews,
  getProgramOverview,
  createProgram,
  renameProgram,
  duplicateProgram,
  deleteProgram,
  addWorkoutToProgram,
  addNewWorkoutToProgram,
  removeWorkoutFromProgram,
  moveWorkoutInProgram,
  listWorkoutsByName,
  type ProgramOverview,
} from './programs'
export {
  getSession,
  saveSession,
  discardSession,
  lastTimeFor,
  lastTimeByExercise,
} from './sessions'
export { onLocalWrite } from './records'
export { listFinishedSessions, deleteSession } from './sessions'
