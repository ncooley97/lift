import { useLiveQuery } from 'dexie-react-hooks'

/**
 * Re-renders when the on-device data a query reads changes. Screens read
 * through this with the functions from src/data, e.g.
 * `const workouts = useLive(() => listRecords('workouts'))`.
 * Returns undefined while the first read is in flight.
 */
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[] = []): T | undefined {
  return useLiveQuery(query, deps)
}
