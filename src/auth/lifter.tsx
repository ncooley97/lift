import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { getProfile, getSignedInEmail, saveProfileName, setSignedInEmail, type Profile } from '../data'
import { checkSignIn as defaultCheckSignIn, type SignIn } from './api'

export interface Lifter {
  /** True until the on-device Profile has been read. */
  loading: boolean
  profile?: Profile
  /** The Access email: fresh from /api/me, or the last one seen when offline. */
  email?: string
  signIn: SignIn['state'] | 'checking'
  rename(name: string): Promise<void>
}

const LifterContext = createContext<Lifter | null>(null)

export function LifterProvider({
  children,
  checkSignIn = defaultCheckSignIn,
}: {
  children: ReactNode
  checkSignIn?: () => Promise<SignIn>
}) {
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<Profile>()
  const [email, setEmail] = useState<string>()
  const [signIn, setSignIn] = useState<Lifter['signIn']>('checking')

  useEffect(() => {
    let cancelled = false
    void Promise.all([getProfile(), getSignedInEmail()]).then(([p, e]) => {
      if (cancelled) return
      setProfile(p)
      setEmail((current) => current ?? e)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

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
    setProfile(await saveProfileName(name))
  }, [])

  return (
    <LifterContext.Provider value={{ loading, profile, email, signIn, rename }}>
      {children}
    </LifterContext.Provider>
  )
}

export function useLifter(): Lifter {
  const lifter = useContext(LifterContext)
  if (!lifter) throw new Error('useLifter needs a LifterProvider')
  return lifter
}
