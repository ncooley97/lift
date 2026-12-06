import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { HistoryScreen } from './HistoryScreen'
import { HistorySessionScreen } from './HistorySessionScreen'
import { SessionScreen } from '../session/SessionScreen'
import { getSession, saveRecord, saveSession, startSession, type Session } from '../data'
import { db } from '../data/db'
import { formatHistoryDate } from './format'

async function finished(name: string, finishedAt: number, reps: number[]): Promise<Session> {
  const squat = await saveRecord('exercises', { name: 'Back Squat' })
  const workout = await saveRecord('workouts', {
    name,
    plannedExercises: [{ id: 'a', exerciseId: squat.id, sets: 3, min: 4, max: 6, unit: 'reps', perSide: false }],
  })
  const s = await startSession(workout.id)
  return saveSession({
    ...s,
    status: 'finished',
    startedAt: finishedAt - 60_000,
    finishedAt,
    exercises: s.exercises.map((e) => ({ ...e, sets: [...reps.map((r) => ({ weight: 100, reps: r })), {}] })),
  })
}

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/history" element={<HistoryScreen />} />
        <Route path="/history/:id" element={<HistorySessionScreen />} />
        <Route path="/session/:id" element={<SessionScreen />} />
        <Route path="/" element={<h1>Today</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('History', () => {
  it('shows an empty state', async () => {
    open('/history')
    expect(await screen.findByText(/Finished sessions show here/)).toBeTruthy()
  })

  it('lists finished sessions newest first with date, workout name and sets logged', async () => {
    const older = Date.now() - 3 * 86_400_000
    const newer = Date.now() - 86_400_000
    await finished('D1 Crunch', older, [5])
    await finished('Push 2', newer, [5, 6])
    await startSession((await db.workouts.toArray())[0].id) // in progress: not listed
    open('/history')
    const list = await screen.findByRole('list', { name: 'Sessions' })
    await within(list).findByText('Push 2')
    const rows = within(list).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual([
      `Push 2${formatHistoryDate(newer)} · 2 sets logged`,
      `D1 Crunch${formatHistoryDate(older)} · 1 set logged`,
    ])
  })

  it('opens the summary, edits in the grid keeping it finished, and Done returns to it', async () => {
    const finishedAt = Date.now() - 86_400_000
    const s = await finished('D1 Crunch', finishedAt, [5])
    open('/history')
    fireEvent.click(await screen.findByRole('link', { name: /D1 Crunch/ }))
    const summary = await screen.findByRole('region', { name: 'Session summary' })
    expect(within(summary).getByText('100 × 5')).toBeTruthy()

    fireEvent.click(within(summary).getByRole('button', { name: 'Edit this session' }))
    fireEvent.click(await screen.findByRole('button', { name: /Back Squat set 2/ }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText('Reps'), { target: { value: '4' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Log set' }))
    await screen.findByRole('button', { name: /Back Squat set 2, logged 100 × 4/ })
    expect(await getSession(s.id)).toMatchObject({ status: 'finished', finishedAt })

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    const back = await screen.findByRole('region', { name: 'Session summary' })
    expect(within(back).getByText('100 × 5, 100 × 4')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete session' })).toBeTruthy()
  })

  it('deletes a session after a confirm, tombstoning it, and returns to History', async () => {
    const s = await finished('D1 Crunch', Date.now() - 1000, [5])
    open(`/history/${s.id}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete session' }))
    const sheet = await screen.findByRole('dialog', { name: 'Delete this session?' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText(/Finished sessions show here/)).toBeTruthy()
    expect(await db.sessions.get(s.id)).toMatchObject({ deleted: true })
  })
})
