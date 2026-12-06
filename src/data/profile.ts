import { listRecords, saveRecord } from './records'
import { getMeta, setMeta } from './meta'
import type { Profile } from './types'

/** The phone's lifter, once named on first launch. */
export async function getProfile(): Promise<Profile | undefined> {
  const [profile] = await listRecords('profile')
  return profile
}

/**
 * One fixed id for the Profile, so a lifter who names themselves on two
 * devices before they sync ends up with one Profile, not two.
 */
const PROFILE_ID = 'profile'

/** Names the lifter, or renames them, keeping a single Profile record. */
export async function saveProfileName(name: string): Promise<Profile> {
  const existing = await getProfile()
  return saveRecord('profile', { id: existing?.id ?? PROFILE_ID, name: name.trim() })
}

const EMAIL_KEY = 'signedInEmail'

/** The last email Access signed this phone in as. Local-only. */
export function getSignedInEmail(): Promise<string | undefined> {
  return getMeta<string>(EMAIL_KEY)
}

export function setSignedInEmail(email: string): Promise<void> {
  return setMeta(EMAIL_KEY, email)
}
