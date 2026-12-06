import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SessionScreen } from './SessionScreen'
import { getInProgressSession, getSession, saveRecord, saveSession, startSession, type Session } from '../data'
import { nextUpWorkoutId } from '../programs/nextUp'

async function setup() {
  const squat = await saveRecord('exercises', { name: 'Back Squat' })
  const press = await saveRecord('exercises', { name: 'Leg Press' })
  const workout = await saveRecord('workouts', {
    name: 'D1 Crunch',
    plannedExercises: [
      { id: 'a', exerciseId: squat.id, sets: 2, min: 4, max: 6, unit: 'reps', perSide: false, setupCue: 'pins at 5' },
      { id: 'b', exerciseId: press.id, sets: 1, min: 10, max: 12, unit: 'reps', perSide: false },
    ],
  })
  return { squat, press, workout }
}

function open(id: string, onSetLogged?: (s: Session) => void) {
  render(
    <MemoryRouter initialEntries={[`/session/${id}`]}>
      <Routes>
        <Route path="/session/:id" element={<SessionScreen onSetLogged={onSetLogged} />} />
        <Route path="/" element={<h1>Today</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function logCell(label: RegExp, reps?: string, weight?: string) {
  fireEvent.click(await screen.findByRole('button', { name: label }))
  const sheet = await screen.findByRole('dialog', { name: / · set / })
  if (weight !== undefined) fireEvent.change(within(sheet).getByLabelText('Weight'), { target: { value: weight } })
  if (reps !== undefined) fireEvent.change(within(sheet).getByLabelText('Reps'), { target: { value: reps } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Log set' }))
}

describe('Session grid', () => {
  it('shows a row per planned exercise with target, cue and last time faintly', async () => {
    const { workout } = await setup()
    const old = await startSession(workout.id)
    await saveSession({
      ...old,
      status: 'finished',
      finishedAt: Date.now() - 1000,
      exercises: [{ ...old.exercises[0], sets: [{ weight: 135, reps: 5 }] }],
    })
    const s = await startSession(workout.id)
    open(s.id)
    expect(await screen.findByText('D1 Crunch')).toBeTruthy()
    expect(screen.getByText('2 × 4–6')).toBeTruthy()
    expect(screen.getByText('pins at 5')).toBeTruthy()
    // Two squat sets, last time had one: both show it.
    expect(await screen.findByRole('button', { name: 'Back Squat set 1, last time 135 × 5' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Back Squat set 2, last time 135 × 5' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Leg Press set 1' })).toBeTruthy()
  })

  it('logs a set prefilled from last time, saves it and outlines the next set', async () => {
    const { workout } = await setup()
    const old = await startSession(workout.id)
    await saveSession({
      ...old,
      status: 'finished',
      finishedAt: Date.now() - 1000,
      exercises: [{ ...old.exercises[0], sets: [{ weight: 135, reps: 5 }] }],
    })
    const s = await startSession(workout.id)
    const logged = vi.fn()
    open(s.id, logged)
    const first = await screen.findByRole('button', { name: /Back Squat set 1/ })
    expect(first.className).toContain('next')
    fireEvent.click(first)
    const sheet = await screen.findByRole('dialog', { name: 'Back Squat · set 1' })
    expect((within(sheet).getByLabelText('Weight') as HTMLInputElement).value).toBe('135')
    expect((within(sheet).getByLabelText('Reps') as HTMLInputElement).value).toBe('5')
    fireEvent.click(within(sheet).getByRole('button', { name: 'More weight' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Log set' }))
    const cell = await screen.findByRole('button', { name: 'Back Squat set 1, logged 140 × 5' })
    expect(cell.className).toContain('logged')
    expect(screen.getByRole('button', { name: /Back Squat set 2/ }).className).toContain('next')
    const saved = await getSession(s.id)
    expect(saved?.exercises[0].sets[0]).toMatchObject({ weight: 140, reps: 5 })
    expect(saved?.exercises[0].sets[0].loggedAt).toBeTypeOf('number')
    expect(logged).toHaveBeenCalledTimes(1)

    // Prefill from the previous set in this Session; an edit isn't a new set.
    fireEvent.click(screen.getByRole('button', { name: /Back Squat set 2/ }))
    const second = await screen.findByRole('dialog', { name: 'Back Squat · set 2' })
    expect((within(second).getByLabelText('Weight') as HTMLInputElement).value).toBe('140')
    fireEvent.click(within(second).getByRole('button', { name: 'Close' }))
    await logCell(/Back Squat set 1, logged/, '6')
    await screen.findByRole('button', { name: 'Back Squat set 1, logged 140 × 6' })
    expect(logged).toHaveBeenCalledTimes(1)
  })

  it('needs reps, takes empty weight as BW, tints low reps yellow and clears', async () => {
    const { workout } = await setup()
    const s = await startSession(workout.id)
    open(s.id)
    fireEvent.click(await screen.findByRole('button', { name: 'Leg Press set 1' }))
    const sheet = await screen.findByRole('dialog', { name: / · set / })
    expect((within(sheet).getByRole('button', { name: 'Log set' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(within(sheet).getByLabelText('Reps'), { target: { value: '8' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Log set' }))
    const cell = await screen.findByRole('button', { name: 'Leg Press set 1, logged BW × 8' })
    expect(cell.className).toContain('low')
    fireEvent.click(cell)
    fireEvent.click(within(await screen.findByRole('dialog', { name: / · set / })).getByRole('button', { name: 'Clear' }))
    expect(await screen.findByRole('button', { name: 'Leg Press set 1' })).toBeTruthy()
    expect((await getSession(s.id))?.exercises[1].sets[0]).toEqual({})
  })

  it('turns Finish green once all sets are logged, then shows the summary and advances Next up', async () => {
    const { workout } = await setup()
    const other = await saveRecord('workouts', { name: 'D2 Crunch', plannedExercises: [] })
    const program = await saveRecord('programs', { name: 'Crunch', workoutIds: [workout.id, other.id] })
    const s = await startSession(workout.id, program.id)
    open(s.id)
    await logCell(/Back Squat set 1/, '5', '135')
    await screen.findByRole('button', { name: /Back Squat set 1, logged/ })
    await logCell(/Back Squat set 2/)
    await screen.findByRole('button', { name: /Back Squat set 2, logged/ })
    expect(screen.getByRole('button', { name: 'Finish' }).className).not.toContain('ready')
    await logCell(/Leg Press set 1/, '12')
    await screen.findByRole('button', { name: /Leg Press set 1, logged/ })
    expect(screen.getByRole('button', { name: 'Finish' }).className).toContain('ready')
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    const summary = await screen.findByRole('region', { name: 'Session summary' })
    expect(within(summary).getByText('135 × 5, 135 × 5')).toBeTruthy()
    expect(within(summary).getByText('BW × 12')).toBeTruthy()
    const done = await getSession(s.id)
    expect(done?.status).toBe('finished')
    expect(done?.finishedAt).toBeTypeOf('number')
    expect(nextUpWorkoutId(program, [done!], new Set([workout.id, other.id]))).toBe(other.id)
    fireEvent.click(within(summary).getByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeTruthy()
  })

  it('confirms Finish with empty sets and leaves them out', async () => {
    const { workout } = await setup()
    const s = await startSession(workout.id)
    open(s.id)
    await logCell(/Back Squat set 1/, '5', '100')
    await screen.findByRole('button', { name: /Back Squat set 1, logged/ })
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    const sheet = await screen.findByRole('dialog', { name: 'Finish session?' })
    expect(sheet.textContent).toContain('2 planned sets are still empty')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Finish' }))
    await screen.findByRole('region', { name: 'Session summary' })
    const done = await getSession(s.id)
    expect(done?.exercises.map((e) => e.sets.length)).toEqual([1, 0])
    expect(await getInProgressSession()).toBeUndefined()
  })

  it('edits a finished session and keeps it finished with Done', async () => {
    const { workout } = await setup()
    const s = await startSession(workout.id)
    const finishedAt = Date.now() - 5000
    await saveSession({
      ...s,
      status: 'finished',
      finishedAt,
      exercises: s.exercises.map((e) => ({ ...e, sets: [{ weight: 100, reps: 5, loggedAt: 1 }] })),
    })
    open(s.id)
    expect(await screen.findByRole('button', { name: 'Done' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull()
    await logCell(/Back Squat set 1, logged/, '7')
    await screen.findByRole('button', { name: 'Back Squat set 1, logged 100 × 7' })
    const saved = await getSession(s.id)
    expect(saved).toMatchObject({ status: 'finished', finishedAt })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('button', { name: 'Edit this session' })).toBeTruthy()
  })

  it('cancels by discarding the session after a confirm', async () => {
    const { workout } = await setup()
    const s = await startSession(workout.id)
    open(s.id)
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    const sheet = await screen.findByRole('dialog', { name: 'Cancel this session?' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Discard session' }))
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeTruthy()
    await expect.poll(() => getSession(s.id)).toBeUndefined()
    expect(await getInProgressSession()).toBeUndefined()
  })
})
