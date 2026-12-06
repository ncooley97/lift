import { describe, expect, it } from 'vitest'
import { getProfile, getSignedInEmail, saveProfileName, setSignedInEmail } from './profile'
import { db } from './db'

describe('profile', () => {
  it('starts with no lifter', async () => {
    expect(await getProfile()).toBeUndefined()
  })

  it('names and renames a single lifter', async () => {
    const first = await saveProfileName('  Nathan ')
    expect(first.name).toBe('Nathan')
    const renamed = await saveProfileName('Nate')
    expect(renamed.id).toBe(first.id)
    expect(await db.profile.count()).toBe(1)
    expect((await getProfile())?.name).toBe('Nate')
    expect(await db.outbox.count()).toBe(1)
  })

  it('remembers the signed-in email locally', async () => {
    await setSignedInEmail('lifter@example.com')
    expect(await getSignedInEmail()).toBe('lifter@example.com')
  })
})
