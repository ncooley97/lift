import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SessionScreen } from './SessionScreen'
import { getSession, saveRecord, saveSession, startSession } from '../data'

async function setup() {
  const squat = await saveRecord('exercises', { name: 'Back Squat' })
  const press = await saveRecord('exercises', { name: 'Leg Press' })
  const workout = await saveRecord('workouts', {
    name: 'D1 Crunch',
    plannedExercises: [
      { id: 'a', exerciseId: squat.id, sets: 1, min: 4, max: 6, unit: 'reps', perSide: false },
      { id: 'b', exerciseId: press.id, sets: 1, min: 10, max: 12, unit: 'reps', perSide: false },
    ],
  })
  return { workout }
}

function open(id: string) {
  render(
    <MemoryRouter initialEntries={[`/session/${id}`]}>
      <Routes>
        <Route path="/session/:id" element={<SessionScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Per-exercise controls', () => {
  it('saves a Note with last time’s note as a hint, and shows notes under the row', async () => {
    const { workout } = await setup()
    const old = await startSession(workout.id)
    await saveSession({
      ...old,
      status: 'finished',
      finishedAt: Date.now() - 1000,
      exercises: [{ ...old.exercises[0], note: 'red band', sets: [{ weight: 135, reps: 5 }] }],
    })
    const s = await startSession(workout.id)
    open(s.id)
    // Last time's note faintly under the name while this one is empty.
    expect(await screen.findByLabelText("Last time's note: red band")).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Back Squat options' }))
    const menu = await screen.findByRole('dialog', { name: 'Back Squat' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Add note' }))
    const sheet = await screen.findByRole('dialog', { name: 'Back Squat · note' })
    expect(within(sheet).getByText('Last time: red band')).toBeTruthy()
    fireEvent.change(within(sheet).getByLabelText('Note'), { target: { value: ' blue band ' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save note' }))

    expect(await screen.findByText('blue band')).toBeTruthy()
    expect(screen.queryByLabelText("Last time's note: red band")).toBeNull()
    expect((await getSession(s.id))?.exercises[0].note).toBe('blue band')
  })

  it('skips an exercise so Finish turns green, then unskips it', async () => {
    const { workout } = await setup()
    const s = await startSession(workout.id)
    await saveSession({ ...s, exercises: [{ ...s.exercises[0], sets: [{ reps: 5 }] }, s.exercises[1]] })
    open(s.id)
    const press = await screen.findByRole('button', { name: 'Leg Press set 1' })
    expect(press.className).toContain('next')
    expect(screen.getByRole('button', { name: 'Finish' }).className).not.toContain('ready')

    fireEvent.click(screen.getByRole('button', { name: 'Leg Press options' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Skip exercise' }))
    await expect.poll(() => screen.getByRole('button', { name: 'Finish' }).className).toContain('ready')
    expect(screen.getByRole('button', { name: 'Leg Press set 1' }).closest('tr')?.className).toContain('skipped')
    expect(screen.getByRole('button', { name: 'Leg Press set 1' }).className).not.toContain('next')
    expect((await getSession(s.id))?.exercises[1].skipped).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Leg Press options' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Unskip exercise' }))
    await expect.poll(() => screen.getByRole('button', { name: 'Finish' }).className).not.toContain('ready')
  })

  it('adds a set with + and removes it only while added and empty', async () => {
    const { workout } = await setup()
    const s = await startSession(workout.id)
    open(s.id)
    fireEvent.click(await screen.findByRole('button', { name: 'Back Squat set 1' }))
    const planned = await screen.findByRole('dialog', { name: 'Back Squat · set 1' })
    expect(within(planned).queryByRole('button', { name: 'Remove set' })).toBeNull()
    fireEvent.click(within(planned).getByRole('button', { name: 'Close' }))

    fireEvent.click(screen.getByRole('button', { name: 'Add a set to Back Squat' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Back Squat set 2' }))
    const added = await screen.findByRole('dialog', { name: 'Back Squat · set 2' })
    fireEvent.click(within(added).getByRole('button', { name: 'Remove set' }))
    await expect.poll(() => screen.queryByRole('button', { name: 'Back Squat set 2' })).toBeNull()
    expect((await getSession(s.id))?.exercises[0].sets).toHaveLength(1)

    // A logged added set can only be cleared.
    fireEvent.click(screen.getByRole('button', { name: 'Add a set to Back Squat' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Back Squat set 2' }))
    const sheet = await screen.findByRole('dialog', { name: 'Back Squat · set 2' })
    fireEvent.change(within(sheet).getByLabelText('Reps'), { target: { value: '5' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Log set' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Back Squat set 2, logged BW × 5' }))
    const logged = await screen.findByRole('dialog', { name: 'Back Squat · set 2' })
    expect(within(logged).queryByRole('button', { name: 'Remove set' })).toBeNull()
    expect(within(logged).getByRole('button', { name: 'Clear' })).toBeTruthy()
  })

  it('works when editing a finished session', async () => {
    const { workout } = await setup()
    const s = await startSession(workout.id)
    await saveSession({
      ...s,
      status: 'finished',
      finishedAt: Date.now(),
      exercises: s.exercises.map((e) => ({ ...e, sets: [{ weight: 100, reps: 5 }] })),
    })
    open(s.id)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a set to Leg Press' }))
    expect(await screen.findByRole('button', { name: 'Leg Press set 2' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Leg Press options' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Add note' }))
    const sheet = await screen.findByRole('dialog', { name: 'Leg Press · note' })
    fireEvent.change(within(sheet).getByLabelText('Note'), { target: { value: 'seat 4' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save note' }))
    expect(await screen.findByText('seat 4')).toBeTruthy()
    const saved = await getSession(s.id)
    expect(saved).toMatchObject({ status: 'finished' })
    expect(saved?.exercises[1]).toMatchObject({ note: 'seat 4', sets: [{ weight: 100, reps: 5 }, {}] })
  })
})
