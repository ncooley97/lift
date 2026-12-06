import 'fake-indexeddb/auto'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { db } from '../data/db'

afterEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
})
