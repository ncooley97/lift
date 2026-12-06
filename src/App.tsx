import { Navigate, NavLink, Route, Routes } from 'react-router'
import { TodayScreen } from './screens/TodayScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { PlaceholderScreen } from './screens/PlaceholderScreen'
import { ExercisesScreen } from './exercises/ExercisesScreen'
import { NameScreen } from './screens/NameScreen'
import { SignInBanner } from './auth/SignInBanner'
import { useLifter } from './auth/lifter'

export const tabs = [
  { path: '/', label: 'Today' },
  { path: '/workouts', label: 'Workouts' },
  { path: '/programs', label: 'Programs' },
  { path: '/exercises', label: 'Exercises' },
  { path: '/history', label: 'History' },
] as const

export function App() {
  const { loading, profile } = useLifter()
  // Reading the Profile from IndexedDB is near-instant; show nothing meanwhile
  // rather than flash the name screen.
  if (loading) return null
  if (!profile) return <NameScreen />

  return (
    <div className="app">
      <SignInBanner />
      <main className="screen">
        <Routes>
          <Route path="/" element={<TodayScreen />} />
          <Route path="/workouts" element={<PlaceholderScreen title="Workouts" />} />
          <Route path="/programs" element={<PlaceholderScreen title="Programs" />} />
          <Route path="/exercises" element={<ExercisesScreen />} />
          <Route path="/history" element={<PlaceholderScreen title="History" />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabs" aria-label="Main">
        {tabs.map((tab) => (
          <NavLink key={tab.path} to={tab.path} end className="tab">
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
