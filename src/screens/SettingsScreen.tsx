import { Link } from 'react-router'
import { Header } from './Header'

export function SettingsScreen() {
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
      <section className="placeholder">
        <p>Name, sign-in and sync will show here.</p>
        <p className="muted">Version {__APP_VERSION__}</p>
      </section>
    </>
  )
}
