import { SIGN_IN_URL } from './api'
import { useLifter } from './lifter'

/** Shown while Access says this phone is signed out. Never blocks the app. */
export function SignInBanner() {
  const { signIn } = useLifter()
  if (signIn !== 'signed-out') return null
  return (
    <div className="banner" role="status">
      <span>Signed out. Everything stays on this phone.</span>
      <a href={SIGN_IN_URL} className="banner-action">
        Sign in again
      </a>
    </div>
  )
}
