import { useState, type FormEvent } from 'react'
import { SIGN_IN_URL } from '../auth/api'
import { useLifter } from '../auth/lifter'

/** First launch, after the Access login: name this phone's lifter. */
export function NameScreen() {
  const { email, signIn, rename } = useLifter()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    await rename(name)
  }

  return (
    <form className="welcome" onSubmit={submit}>
      <h1>Welcome to Lift</h1>
      {email ? (
        <p className="muted">Signed in as {email}</p>
      ) : signIn === 'signed-out' ? (
        <p className="muted">
          Not signed in. <a href={SIGN_IN_URL}>Sign in</a>
        </p>
      ) : null}
      <label className="field">
        <span>What should we call you?</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="given-name"
          autoFocus
          maxLength={60}
          placeholder="Your name"
        />
      </label>
      <button type="submit" className="primary" disabled={!name.trim() || saving}>
        Continue
      </button>
    </form>
  )
}
