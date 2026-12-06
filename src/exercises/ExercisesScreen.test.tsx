import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { ExercisesScreen } from './ExercisesScreen'
import { listExercises, saveRecord, type Exercise } from '../data'

async function exercise(name: string): Promise<Exercise> {
  return saveRecord('exercises', { name })
}

function open() {
  render(<ExercisesScreen />)
}

async function typeNew(name: string) {
  fireEvent.click(screen.getByRole('button', { name: '+ New exercise' }))
  const dialog = await screen.findByRole('dialog', { name: 'New exercise' })
  fireEvent.change(within(dialog).getByLabelText('Exercise name'), { target: { value: name } })
  return dialog
}

describe('Exercises tab', () => {
  it('lists every exercise with the workouts that use it', async () => {
    const squat = await exercise('Back Squat')
    await exercise('Leg Press')
    const plan = { id: 'p', exerciseId: squat.id, sets: 4, min: 4, max: 6, unit: 'reps' as const, perSide: false }
    await saveRecord('workouts', { name: 'D1 Home', plannedExercises: [plan] })
    await saveRecord('workouts', { name: 'D1 Crunch', plannedExercises: [plan] })
    open()
    const list = screen.getByRole('list', { name: 'Exercises' })
    expect(await within(list).findByText('In D1 Crunch, D1 Home')).toBeTruthy()
    expect(within(list).getByText('Not in any workout')).toBeTruthy()
  })

  it('adds a new exercise', async () => {
    open()
    const dialog = await typeNew('Goblet Squat')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create “Goblet Squat”' }))
    expect(await screen.findByText('Goblet Squat')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the existing exercise for the same name', async () => {
    await exercise('Goblet Squat')
    open()
    const dialog = await typeNew('goblet squats')
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Open “Goblet Squat”' }))
    const sheet = await screen.findByRole('dialog', { name: 'Goblet Squat' })
    expect(within(sheet).getByText(/Already in your list/)).toBeTruthy()
    expect(await listExercises()).toHaveLength(1)
  })

  it('warns about a near match and creates it on the second tap', async () => {
    await exercise('Seated DB Shoulder Press')
    open()
    const dialog = await typeNew('Seated DB shoulder raise')
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Create “Seated DB shoulder raise”' }))
    const warning = await within(dialog).findByRole('alert')
    expect(warning.textContent).toContain('Looks like Seated DB Shoulder Press')
    expect(await listExercises()).toHaveLength(1)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create “Seated DB shoulder raise” anyway' }))
    await expect.poll(async () => (await listExercises()).length).toBe(2)
  })

  it('refuses a rename to another exercise’s name', async () => {
    await exercise('Barbell Row')
    await exercise('Pendlay Row')
    open()
    fireEvent.click(await screen.findByText('Pendlay Row'))
    const sheet = await screen.findByRole('dialog', { name: 'Pendlay Row' })
    fireEvent.change(within(sheet).getByLabelText('Name'), { target: { value: 'BB Row' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Rename' }))
    expect((await within(sheet).findByRole('alert')).textContent).toContain('“Barbell Row” already exists')
  })

  it('deletes only an unused exercise', async () => {
    const squat = await exercise('Back Squat')
    await exercise('Reverse Lunge')
    await saveRecord('workouts', {
      name: 'D1 Home',
      plannedExercises: [{ id: 'p', exerciseId: squat.id, sets: 4, min: 4, max: 6, unit: 'reps', perSide: false }],
    })
    open()
    fireEvent.click(await screen.findByText('Back Squat'))
    let sheet = await screen.findByRole('dialog', { name: 'Back Squat' })
    expect(within(sheet).queryByRole('button', { name: /Delete/ })).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))

    fireEvent.click(screen.getByText('Reverse Lunge'))
    sheet = await screen.findByRole('dialog', { name: 'Reverse Lunge' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Delete exercise' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Tap again to delete' }))
    await expect.poll(async () => (await listExercises()).map((e) => e.name)).toEqual(['Back Squat'])
  })

  it('flags near-duplicates in yellow and merges them', async () => {
    await exercise('Cable Lateral Raise (single arm)')
    const keep = await exercise('Single-Arm Cable Lateral Raise')
    await exercise('Face Pull')
    open()
    expect(await screen.findAllByText(/^Looks like/)).toHaveLength(2)
    fireEvent.click(screen.getByText('Cable Lateral Raise (single arm)'))
    const sheet = await screen.findByRole('dialog', { name: 'Cable Lateral Raise (single arm)' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Merge with Single-Arm Cable Lateral Raise' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Single-Arm Cable Lateral Raise' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Merge into “Single-Arm Cable Lateral Raise”' }))
    await expect.poll(async () => (await listExercises()).map((e) => e.id)).toContain(keep.id)
    await expect.poll(async () => (await listExercises()).length).toBe(2)
    expect(screen.queryByText(/^Looks like/)).toBeNull()
  })
})
