import { Link } from 'react-router'
import { Header } from './Header'

export function TodayScreen() {
  return (
    <>
      <Header
        title="Today"
        right={
          <Link to="/settings" className="header-button" aria-label="Settings">
            Settings
          </Link>
        }
      />
      <section className="placeholder">
        <p>Your next workout will show here.</p>
      </section>
    </>
  )
}
