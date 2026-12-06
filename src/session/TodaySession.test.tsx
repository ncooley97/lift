import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useParams } from 'react-router'
import { TodaySession } from './TodaySession'
import { getInProgressSession, saveRecord, startSession } from '../data'

function SessionStub() {
  return <h1>Session {useParams().id}</h1>
}

function open() {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<><TodaySession part="resume" /><TodaySession part="start" /></>} />
        <Route path="/session/:id" element={<SessionStub />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Today: session', () => {
  it('starts any workout from Start another workout', async () => {
    await saveRecord('workouts', { name: 'D2 Crunch', plannedExercises: [] })
    await saveRecord('workouts', { name: 'D1 Home', plannedExercises: [] })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Start another workout' }))
    const sheet = await screen.findByRole('dialog', { name: 'Start a workout' })
    const names = within(sheet).getAllByRole('button').map((b) => b.querySelector('.row-title')?.textContent).filter(Boolean)
    expect(names).toEqual(['D1 Home', 'D2 Crunch'])
    fireEvent.click(within(sheet).getByText('D2 Crunch'))
    await expect.poll(async () => (await getInProgressSession())?.workoutName).toBe('D2 Crunch')
    const running = await getInProgressSession()
    expect(await screen.findByRole('heading', { name: `Session ${running!.id}` })).toBeTruthy()
  })

  it('offers Resume while a session is in progress', async () => {
    const w = await saveRecord('workouts', { name: 'D1 Crunch', plannedExercises: [] })
    const s = await startSession(w.id)
    open()
    const card = await screen.findByRole('link', { name: /Resume D1 Crunch/ })
    expect(card.textContent).toContain('0 min')
    expect(screen.queryByRole('button', { name: 'Start another workout' })).toBeNull()
    fireEvent.click(card)
    expect(await screen.findByRole('heading', { name: `Session ${s.id}` })).toBeTruthy()
  })
})
