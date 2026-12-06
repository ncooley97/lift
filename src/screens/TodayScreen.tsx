import { Link } from 'react-router'
import { Header } from './Header'
import { TodayPrograms } from '../programs/TodayPrograms'
import { TodaySession } from '../session/TodaySession'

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
      <TodaySession part="resume" />
      <TodayPrograms />
      <TodaySession part="start" />
    </>
  )
}
