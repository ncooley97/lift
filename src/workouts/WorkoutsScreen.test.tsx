import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { WorkoutsScreen } from './WorkoutsScreen'
import { WorkoutScreen } from './WorkoutScreen'
import { getWorkout, listWorkouts, saveRecord, type Exercise, type Workout } from '../data'

function openAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/workouts" element={<WorkoutsScreen />} />
        <Route path="/workouts/:id" element={<WorkoutScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function exercise(name: string): Promise<Exercise> {
  return saveRecord('exercises', { name })
}

async function workout(name: string, ...exercises: Exercise[]): Promise<Workout> {
  return saveRecord('workouts', {
    name,
    plannedExercises: exercises.map((e, i) => ({
      id: `p${i}`,
      exerciseId: e.id,
      sets: 4,
      min: 4,
      max: 6,
      unit: 'reps' as const,
      perSide: false,
    })),
  })
}

async function stored(id: string): Promise<Workout> {
  return (await getWorkout(id))!
}

describe('Workouts tab', () => {
  it('lists workouts by name with their exercise counts', async () => {
    const squat = await exercise('Back Squat')
    await workout('D2 Home')
    await workout('D1 Crunch', squat)
    openAt('/workouts')
    const list = screen.getByRole('list', { name: 'Workouts' })
    await within(list).findByText('D1 Crunch')
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual(['D1 Crunch1 exercise', 'D2 Home0 exercises'])
  })

  it('makes a new workout as a copy of another and opens it', async () => {
    const squat = await exercise('Back Squat')
    await workout('D1 Crunch', squat)
    openAt('/workouts')
    fireEvent.click(screen.getByRole('button', { name: '+ New workout' }))
    const sheet = await screen.findByRole('dialog', { name: 'New workout' })
    fireEvent.click(await within(sheet).findByRole('button', { name: /D1 Crunch/ }))
    const naming = await screen.findByRole('dialog', { name: 'Copy of D1 Crunch' })
    fireEvent.change(within(naming).getByLabelText('Name'), { target: { value: 'D1 Home' } })
    fireEvent.click(within(naming).getByRole('button', { name: 'Create workout' }))
    expect(await screen.findByRole('heading', { name: 'D1 Home' })).toBeTruthy()
    expect(await screen.findByText('Back Squat')).toBeTruthy()
    expect((await listWorkouts()).map((w) => w.name)).toEqual(['D1 Crunch', 'D1 Home'])
  })
})

describe('Workout builder', () => {
  it('shows cards with the target on the right and the setup cue underneath', async () => {
    const squat = await exercise('Back Squat')
    const plank = await exercise('Plank')
    const w = await workout('D1 Home', squat, plank)
    await saveRecord('workouts', {
      ...w,
      plannedExercises: [
        { ...w.plannedExercises[0], setupCue: 'belt on' },
        { ...w.plannedExercises[1], sets: 3, min: 45, max: 45, unit: 'seconds' },
      ],
    })
    openAt(`/workouts/${w.id}`)
    const cards = await screen.findByRole('list', { name: 'Exercises in this workout' })
    expect(await within(cards).findByText('4 × 4–6')).toBeTruthy()
    expect(within(cards).getByText('belt on')).toBeTruthy()
    expect(within(cards).getByText('3 × 45 s')).toBeTruthy()
  })

  it('adds an exercise as 3 × 8–12 reps and edits its target', async () => {
    await exercise('Bulgarian Split Squat')
    const w = await workout('D3 Home')
    openAt(`/workouts/${w.id}`)
    fireEvent.click(await screen.findByRole('button', { name: '+ Add exercise' }))
    const picker = await screen.findByRole('dialog', { name: 'Add exercise' })
    fireEvent.click(await within(picker).findByText('Bulgarian Split Squat'))

    const sheet = await screen.findByRole('dialog', { name: 'Bulgarian Split Squat' })
    expect(within(sheet).getByLabelText('Target').textContent).toBe('3 × 8–12')
    fireEvent.click(within(sheet).getByRole('button', { name: 'More sets' }))
    await expect.poll(async () => (await stored(w.id)).plannedExercises[0]?.sets).toBe(4)
    // Raising min above max pushes max up.
    fireEvent.change(within(sheet).getByLabelText('Min'), { target: { value: '14' } })
    await expect.poll(async () => (await stored(w.id)).plannedExercises[0]?.max).toBe(14)
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Per side' }))
    fireEvent.change(within(sheet).getByLabelText('Setup cue'), { target: { value: 'rear foot on bench' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))

    const cards = await screen.findByRole('list', { name: 'Exercises in this workout' })
    expect(await within(cards).findByText('4 × 14 /side')).toBeTruthy()
    expect(await within(cards).findByText('rear foot on bench')).toBeTruthy()
  })

  it('swaps an exercise and keeps its target', async () => {
    const squat = await exercise('Back Squat')
    await exercise('Front Squat')
    const w = await workout('D1 Home', squat)
    openAt(`/workouts/${w.id}`)
    fireEvent.click(await screen.findByText('Back Squat'))
    const sheet = await screen.findByRole('dialog', { name: 'Back Squat' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Swap exercise' }))
    const picker = await screen.findByRole('dialog', { name: 'Swap exercise' })
    fireEvent.click(await within(picker).findByText('Front Squat'))
    expect(await screen.findByRole('dialog', { name: 'Front Squat' })).toBeTruthy()
    const p = (await stored(w.id)).plannedExercises[0]
    expect(p).toMatchObject({ sets: 4, min: 4, max: 6 })
  })

  it('moves and removes from the edit sheet', async () => {
    const a = await exercise('Bench Press')
    const b = await exercise('Incline DB Press')
    const w = await workout('D2 Crunch', a, b)
    openAt(`/workouts/${w.id}`)
    fireEvent.click(await screen.findByText('Incline DB Press'))
    let sheet = await screen.findByRole('dialog', { name: 'Incline DB Press' })
    expect((within(sheet).getByRole('button', { name: '↓ Move down' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(sheet).getByRole('button', { name: '↑ Move up' }))
    await expect.poll(async () => (await stored(w.id)).plannedExercises.map((p) => p.exerciseId)).toEqual([b.id, a.id])

    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
    fireEvent.click(screen.getByText('Bench Press'))
    sheet = await screen.findByRole('dialog', { name: 'Bench Press' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Tap again to remove' }))
    await expect.poll(async () => (await stored(w.id)).plannedExercises.map((p) => p.exerciseId)).toEqual([b.id])
  })

  it('reorders by dragging a card’s handle', async () => {
    const names = ['Deadlift', 'Hip Thrust', 'Leg Curl']
    const w = await workout('D3 Crunch', ...(await Promise.all(names.map(exercise))))
    openAt(`/workouts/${w.id}`)
    const cards = await screen.findByRole('list', { name: 'Exercises in this workout' })
    await within(cards).findByText('Deadlift')
    // jsdom has no layout: stack the cards 60px tall with an 8px gap.
    ;[...cards.children].forEach((el, i) => {
      el.getBoundingClientRect = () => ({ top: i * 68, height: 60 }) as DOMRect
    })
    const handle = within(cards).getAllByTestId('drag-handle')[0]
    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 30, button: 0, pointerType: 'touch' })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 175, pointerType: 'touch' })
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 175, pointerType: 'touch' })
    await expect
      .poll(async () => (await stored(w.id)).plannedExercises.map((p) => p.id))
      .toEqual(['p1', 'p2', 'p0'])
  })

  it('renames, duplicates and deletes from the header menu', async () => {
    const squat = await exercise('Back Squat')
    const w = await workout('D1', squat)
    openAt(`/workouts/${w.id}`)
    const menu = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Workout menu' }))
      return screen.findByRole('dialog')
    }

    fireEvent.click(within(await menu()).getByRole('button', { name: 'Rename' }))
    const rename = await screen.findByRole('dialog', { name: 'Rename workout' })
    fireEvent.change(within(rename).getByLabelText('Name'), { target: { value: 'D1 Crunch' } })
    fireEvent.click(within(rename).getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('heading', { name: 'D1 Crunch' })).toBeTruthy()

    fireEvent.click(within(await menu()).getByRole('button', { name: 'Duplicate' }))
    expect(await screen.findByRole('heading', { name: 'D1 Crunch copy' })).toBeTruthy()
    expect(await screen.findByText('Back Squat')).toBeTruthy()

    fireEvent.click(within(await menu()).getByRole('button', { name: 'Delete workout' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete D1 Crunch copy?' })
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('heading', { name: 'Workouts' })).toBeTruthy()
    await expect.poll(async () => (await listWorkouts()).map((x) => x.name)).toEqual(['D1 Crunch'])
  })
})
