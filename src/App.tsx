import { Navigate, NavLink, Route, Routes } from 'react-router'
import { TodayScreen } from './screens/TodayScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ExercisesScreen } from './exercises/ExercisesScreen'
import { NameScreen } from './screens/NameScreen'
import { SignInBanner } from './auth/SignInBanner'
import { useLifter } from './auth/lifter'
import { WorkoutsScreen } from './workouts/WorkoutsScreen'
import { WorkoutScreen } from './workouts/WorkoutScreen'
import { ProgramsScreen } from './programs/ProgramsScreen'
import { ProgramScreen } from './programs/ProgramScreen'
import { SessionScreen } from './session/SessionScreen'
import { HistoryScreen } from './history/HistoryScreen'
import { HistorySessionScreen } from './history/HistorySessionScreen'

export const tabs = [
  { path: '/', label: 'Today' },
  { path: '/workouts', label: 'Workouts' },
  { path: '/programs', label: 'Programs' },
  { path: '/exercises', label: 'Exercises' },
  { path: '/history', label: 'History' },
] as const

export function App() {
  const { loading, restoring, profile } = useLifter()
  // A new device pulls the lifter's data first, so a returning lifter skips naming.
  if (restoring) return <p className="welcome muted">Loading your data…</p>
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
          <Route path="/workouts" element={<WorkoutsScreen />} />
          <Route path="/workouts/:id" element={<WorkoutScreen />} />
          <Route path="/programs" element={<ProgramsScreen />} />
          <Route path="/programs/:id" element={<ProgramScreen />} />
          <Route path="/exercises" element={<ExercisesScreen />} />
          <Route path="/session/:id" element={<SessionScreen />} />
          <Route path="/history" element={<HistoryScreen />} />
          <Route path="/history/:id" element={<HistorySessionScreen />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabs" aria-label="Main">
        {tabs.map((tab) => (
          <NavLink key={tab.path} to={tab.path} end={tab.path === '/'} className="tab">
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
