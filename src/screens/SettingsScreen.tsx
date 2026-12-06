import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Header } from './Header'
import { SIGN_IN_URL } from '../auth/api'
import { useLifter } from '../auth/lifter'
import { SyncSection } from '../sync'

export function SettingsScreen() {
  const { profile, email, signIn, rename } = useLifter()
  const [name, setName] = useState(profile?.name ?? '')
  const changed = name.trim() !== '' && name.trim() !== profile?.name

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (changed) await rename(name)
  }

  return (
    <>
      <Header
        title="Settings"
        left={
          <Link to="/" className="header-button">
            Back
          </Link>
        }
      />
      <form className="settings" onSubmit={save}>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        {changed && (
          <button type="submit" className="primary">
            Save name
          </button>
        )}
        <div className="field">
          <span>Email</span>
          <p className="value">{email ?? 'Not signed in yet'}</p>
          {signIn === 'signed-out' && (
            <a href={SIGN_IN_URL} className="primary">
              Sign in again
            </a>
          )}
        </div>
        <SyncSection />
        <p className="muted">Version {__APP_VERSION__}</p>
      </form>
    </>
  )
}
