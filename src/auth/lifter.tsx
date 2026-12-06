import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getProfile, getSignedInEmail, saveProfileName, setSignedInEmail, type Profile } from '../data'
import { checkSignIn as defaultCheckSignIn, type SignIn } from './api'

export interface Lifter {
  /** True until the on-device Profile has been read. */
  loading: boolean
  /** True while a new device pulls the lifter's data before showing anything. */
  restoring: boolean
  profile?: Profile
  /** The Access email: fresh from /api/me, or the last one seen when offline. */
  email?: string
  signIn: SignIn['state'] | 'checking'
  rename(name: string): Promise<void>
}

/** A new device's first pull (src/sync): `needed` when the store is empty. */
export interface Restore {
  needed(): Promise<boolean>
  run(): Promise<unknown>
}

/** Past this, a slow first pull stops holding up the app; it carries on behind. */
const RESTORE_TIMEOUT_MS = 15000

const LifterContext = createContext<Lifter | null>(null)

export function LifterProvider({
  children,
  checkSignIn = defaultCheckSignIn,
  restore,
}: {
  children: ReactNode
  checkSignIn?: () => Promise<SignIn>
  restore?: Restore
}) {
  // Live, so a Profile pulled by sync shows up without a reload.
  const stored = useLiveQuery(async () => ({ profile: await getProfile() }), [])
  const [email, setEmail] = useState<string>()
  const [signIn, setSignIn] = useState<Lifter['signIn']>('checking')
  const [restoreState, setRestoreState] = useState<'checking' | 'restoring' | 'done'>(restore ? 'checking' : 'done')

  useEffect(() => {
    let cancelled = false
    void getSignedInEmail().then((e) => {
      if (!cancelled) setEmail((current) => current ?? e)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!restore) return
    let cancelled = false
    const finish = () => {
      if (!cancelled) setRestoreState('done')
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    void (async () => {
      try {
        if (!(await restore.needed())) return
        if (!cancelled) setRestoreState('restoring')
        await Promise.race([restore.run(), new Promise((r) => (timer = setTimeout(r, RESTORE_TIMEOUT_MS)))])
      } catch {
        // Fall through to the normal app.
      } finally {
        clearTimeout(timer)
        finish()
      }
    })()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [restore])

  useEffect(() => {
    let cancelled = false
    const check = async () => {
      const result = await checkSignIn()
      if (cancelled) return
      setSignIn(result.state)
      if (result.state === 'signed-in') {
        setEmail(result.email)
        await setSignedInEmail(result.email)
      }
    }
    void check()
    // Re-check when the app comes back to the foreground or online, so the
    // banner clears after signing in again and appears once a session expires.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    const onOnline = () => void check()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [checkSignIn])

  const rename = useCallback(async (name: string) => {
    await saveProfileName(name)
  }, [])

  const value: Lifter = {
    loading: stored === undefined || restoreState === 'checking',
    restoring: restoreState === 'restoring',
    profile: stored?.profile,
    email,
    signIn,
    rename,
  }
  return (
    <LifterContext.Provider value={value}>
      {children}
    </LifterContext.Provider>
  )
}

export function useLifter(): Lifter {
  const lifter = useContext(LifterContext)
  if (!lifter) throw new Error('useLifter needs a LifterProvider')
  return lifter
}
