import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { ProgramsScreen } from './ProgramsScreen'
import { ProgramScreen } from './ProgramScreen'
import { TodayPrograms } from './TodayPrograms'
import { getInProgressSession, getRecord, listRecords, saveRecord, startSession } from '../data'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<TodayPrograms />} />
        <Route path="/programs" element={<ProgramsScreen />} />
        <Route path="/programs/:id" element={<ProgramScreen />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent

async function setup() {
  const d1 = await saveRecord('workouts', { name: 'D1 Crunch', plannedExercises: [] })
  const d2 = await saveRecord('workouts', { name: 'D2 Crunch', plannedExercises: [] })
  const d3 = await saveRecord('workouts', { name: 'D3 Crunch', plannedExercises: [] })
  const program = await saveRecord('programs', { name: 'Crunch', workoutIds: [d1.id, d2.id, d3.id] })
  return { d1, d2, d3, program }
}

async function finish(workoutId: string, programId: string) {
  await saveRecord('sessions', {
    workoutId,
    programId,
    workoutName: 'x',
    status: 'finished',
    startedAt: 1,
    finishedAt: 2,
    exercises: [],
  })
}

describe('Programs tab', () => {
  it('shows each program with Next up and the rotation, next highlighted', async () => {
    const { d1, program } = await setup()
    await finish(d1.id, program.id)
    renderAt('/programs')
    expect(await screen.findByText('Next up: D2 Crunch')).toBeTruthy()
    const chips = screen.getByRole('list', { name: 'Crunch rotation' })
    const next = within(chips).getByText('D2 Crunch')
    expect(next.className).toContain('next')
    expect(within(chips).getByText('D1 Crunch').className).not.toContain('next')
  })

  it('creates a program and opens it', async () => {
    renderAt('/programs')
    fireEvent.click(screen.getByRole('button', { name: '+ New program' }))
    const dialog = await screen.findByRole('dialog', { name: 'New program' })
    fireEvent.change(within(dialog).getByLabelText('Program name'), { target: { value: 'Home' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create program' }))
    await expect.poll(async () => (await listRecords('programs')).map((p) => p.name)).toEqual(['Home'])
    const [p] = await listRecords('programs')
    await expect.poll(where).toBe(`/programs/${p.id}`)
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy()
  })
})

describe('Program screen', () => {
  it('marks Next and Last done, reorders and removes', async () => {
    const { d1, d2, d3, program } = await setup()
    await finish(d1.id, program.id)
    renderAt(`/programs/${program.id}`)
    const list = await screen.findByRole('list', { name: 'Rotation' })
    const rows = () => within(list).getAllByRole('listitem')
    await expect.poll(() => rows().length).toBe(3)
    expect(within(rows()[0]).getByText('Last done')).toBeTruthy()
    expect(within(rows()[1]).getByText('Next')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Move D3 Crunch up' }))
    await expect.poll(async () => (await getRecord('programs', program.id))?.workoutIds).toEqual([d1.id, d3.id, d2.id])
    fireEvent.click(screen.getByRole('button', { name: 'Remove D1 Crunch from program' }))
    await expect.poll(async () => (await getRecord('programs', program.id))?.workoutIds).toEqual([d3.id, d2.id])
    expect(await getRecord('workouts', d1.id)).toBeTruthy()
  })

  it('adds an existing workout, and a new one which opens', async () => {
    const other = await saveRecord('workouts', { name: 'D1 Home', plannedExercises: [] })
    const { program } = await setup()
    renderAt(`/programs/${program.id}`)
    fireEvent.click(await screen.findByRole('button', { name: '+ Add a workout' }))
    let sheet = await screen.findByRole('dialog', { name: 'Add a workout' })
    expect(((await within(sheet).findByText('D1 Crunch')).closest('button') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(await within(sheet).findByText('D1 Home'))
    await expect.poll(async () => (await getRecord('programs', program.id))?.workoutIds.at(-1)).toBe(other.id)

    fireEvent.click(screen.getByRole('button', { name: '+ Add a workout' }))
    sheet = await screen.findByRole('dialog', { name: 'Add a workout' })
    fireEvent.click(within(sheet).getByRole('button', { name: '+ New workout' }))
    const naming = await screen.findByRole('dialog', { name: 'New workout' })
    fireEvent.change(within(naming).getByLabelText('Workout name'), { target: { value: 'D4 Crunch' } })
    fireEvent.click(within(naming).getByRole('button', { name: 'Create workout' }))
    await expect.poll(async () => (await listRecords('workouts')).length).toBe(5)
    const created = (await listRecords('workouts')).find((w) => w.name === 'D4 Crunch')!
    expect(created.plannedExercises).toEqual([])
    await expect.poll(where).toBe(`/workouts/${created.id}`)
    expect((await getRecord('programs', program.id))?.workoutIds.at(-1)).toBe(created.id)
  })

  it('renames, duplicates and deletes from the menu', async () => {
    const { program } = await setup()
    renderAt(`/programs/${program.id}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Program menu' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Rename' }))
    const rename = await screen.findByRole('dialog', { name: 'Rename program' })
    fireEvent.change(within(rename).getByLabelText('Program name'), { target: { value: 'Crunch 3-day' } })
    fireEvent.click(within(rename).getByRole('button', { name: 'Rename' }))
    expect(await screen.findByRole('heading', { name: 'Crunch 3-day' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Program menu' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Duplicate' }))
    expect(await screen.findByRole('heading', { name: 'Crunch 3-day copy' })).toBeTruthy()
    expect(await listRecords('workouts')).toHaveLength(6)

    fireEvent.click(screen.getByRole('button', { name: 'Program menu' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete Crunch 3-day copy?' })
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete program' }))
    await expect.poll(where).toBe('/programs')
    await expect.poll(async () => (await listRecords('programs')).map((p) => p.name)).toEqual(['Crunch 3-day'])
  })
})

describe('Today programs', () => {
  it('prompts to make a program when there are none', async () => {
    renderAt('/')
    expect((await screen.findByRole('link', { name: 'Go to Programs' })).getAttribute('href')).toBe('/programs')
  })

  it('starts Next up from its program and opens the session', async () => {
    const { d1, d2, program } = await setup()
    await finish(d1.id, program.id)
    renderAt('/')
    expect(await screen.findByText('Next up: D2 Crunch')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start D2 Crunch' }))
    await expect.poll(async () => (await getInProgressSession())?.workoutId).toBe(d2.id)
    const session = (await getInProgressSession())!
    expect(session.programId).toBe(program.id)
    await expect.poll(where).toBe(`/session/${session.id}`)
  })

  it('hides Start while a session is in progress', async () => {
    const { d3 } = await setup()
    await startSession(d3.id)
    renderAt('/')
    expect(await screen.findByText('Next up: D1 Crunch')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Start/ })).toBeNull()
  })
})
