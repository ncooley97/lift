import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SessionScreen } from './SessionScreen'
import { getMeta, saveRecord, saveSession, setMeta, startSession } from '../data'
import { REST_TIMER_KEY, type RestTimer } from './restTimer'

async function setup() {
  const squat = await saveRecord('exercises', { name: 'Back Squat' })
  const press = await saveRecord('exercises', { name: 'Leg Press' })
  const workout = await saveRecord('workouts', {
    name: 'D1 Crunch',
    plannedExercises: [
      { id: 'a', exerciseId: squat.id, sets: 2, min: 4, max: 6, unit: 'reps', perSide: false },
      { id: 'b', exerciseId: press.id, sets: 1, min: 10, max: 12, unit: 'reps', perSide: false },
    ],
  })
  return startSession(workout.id)
}

function open(id: string) {
  render(
    <MemoryRouter initialEntries={[`/session/${id}`]}>
      <Routes>
        <Route path="/session/:id" element={<SessionScreen />} />
        <Route path="/" element={<h1>Today</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function logCell(label: RegExp, reps = '5', weight = '100') {
  fireEvent.click(await screen.findByRole('button', { name: label }))
  const sheet = await screen.findByRole('dialog', { name: / · set / })
  fireEvent.change(within(sheet).getByLabelText('Weight'), { target: { value: weight } })
  fireEvent.change(within(sheet).getByLabelText('Reps'), { target: { value: reps } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Log set' }))
}

const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const bar = () => screen.findByRole('button', { name: /^Resting, / })

describe('Rest timer', () => {
  const vibrate = vi.fn()
  beforeEach(() => {
    // Fake only the clock and the ticking; IndexedDB and findBy keep real timeouts.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    vibrate.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('asks after a newly logged set, outlines 1:30 by default, and No timer closes it', async () => {
    const s = await setup()
    open(s.id)
    await logCell(/Back Squat set 1/)
    const prompt = await screen.findByRole('dialog', { name: 'Set logged. Rest?' })
    for (const t of ['0:30', '1:00', '2:00', '3:00', '5:00']) expect(within(prompt).getByRole('button', { name: t })).toBeTruthy()
    expect(within(prompt).getByRole('button', { name: '1:30, last used' }).className).toContain('last')
    fireEvent.click(within(prompt).getByRole('button', { name: 'No timer' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Resting, / })).toBeNull()

    // Editing a logged set doesn't ask.
    await logCell(/Back Squat set 1, logged/, '6')
    await screen.findByRole('button', { name: 'Back Squat set 1, logged 100 × 6' })
    expect(screen.queryByRole('dialog', { name: 'Set logged. Rest?' })).toBeNull()
  })

  it("doesn't ask after the Session's last set", async () => {
    const s = await setup()
    await saveSession({
      ...s,
      exercises: s.exercises.map((e, i) => ({ ...e, sets: i === 0 ? [{ weight: 100, reps: 5 }, { weight: 100, reps: 5 }] : [{}] })),
    })
    open(s.id)
    await logCell(/Leg Press set 1/, '10')
    await screen.findByRole('button', { name: /Leg Press set 1, logged/ })
    expect(screen.queryByRole('dialog', { name: 'Set logged. Rest?' })).toBeNull()
  })

  it('counts down, adjusts, ends green with a vibration and remembers the preset', async () => {
    const s = await setup()
    open(s.id)
    await logCell(/Back Squat set 1/)
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Set logged. Rest?' })).getByRole('button', { name: '1:00' }))
    expect((await bar()).textContent).toContain('1:00')
    const stored = await getMeta<RestTimer>(REST_TIMER_KEY)
    expect(stored).toMatchObject({ sessionId: s.id, endsAt: Date.now() + 60_000 })
    expect(await getMeta('restPresetSeconds')).toBe(60)

    await tick(15_000)
    expect((await bar()).textContent).toContain('0:45')

    fireEvent.click(await bar())
    const sheet = await screen.findByRole('dialog', { name: 'Rest timer' })
    expect(within(sheet).getByLabelText('Rest left').textContent).toBe('0:45')
    fireEvent.click(within(sheet).getByRole('button', { name: '+30 s' }))
    expect(await within(sheet).findByText('1:15')).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: '−15 s' }))
    expect(await within(sheet).findByText('1:00')).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Keep resting' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    // The next prompt outlines the last used time.
    await logCell(/Back Squat set 2/)
    const prompt = await screen.findByRole('dialog', { name: 'Set logged. Rest?' })
    expect(within(prompt).getByRole('button', { name: '1:00, last used' })).toBeTruthy()
    fireEvent.click(within(prompt).getByRole('button', { name: 'No timer' }))

    await tick(60_000)
    expect((await screen.findByRole('status')).textContent).toContain('Rest over')
    expect(vibrate).toHaveBeenCalledTimes(1)
    await tick(8_000)
    expect(screen.queryByRole('status')).toBeNull()
    await vi.waitFor(async () => expect(await getMeta(REST_TIMER_KEY)).toBeNull())
  })

  it('Skip rest ends the timer', async () => {
    const s = await setup()
    open(s.id)
    await logCell(/Back Squat set 1/)
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Set logged. Rest?' })).getByRole('button', { name: /1:30/ }))
    fireEvent.click(await bar())
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Rest timer' })).getByRole('button', { name: 'Skip rest' }))
    await vi.waitFor(async () => expect(await getMeta(REST_TIMER_KEY)).toBeNull())
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: /^Resting, / })).toBeNull())
    expect(screen.queryByRole('status')).toBeNull()
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('picks up a stored timer after the app reopens, from its end timestamp', async () => {
    const s = await setup()
    await setMeta(REST_TIMER_KEY, { sessionId: s.id, endsAt: Date.now() + 42_000, durationMs: 90_000 })
    open(s.id)
    expect((await bar()).textContent).toContain('0:42')
    await tick(2_000)
    // The clock's interval may start a beat after the first render, so give it
    // up to one more tick to repaint.
    await expect
      .poll(async () => {
        const text = (await bar()).textContent
        if (!/0:(40|39)/.test(text ?? '')) await tick(250)
        return text
      })
      .toMatch(/0:(40|39)/)
  })

  it("isn't shown for another Session or when editing a finished one", async () => {
    const s = await setup()
    await saveSession({ ...s, status: 'finished', finishedAt: Date.now() })
    await setMeta(REST_TIMER_KEY, { sessionId: s.id, endsAt: Date.now() + 42_000, durationMs: 90_000 })
    open(s.id)
    expect(await screen.findByRole('button', { name: 'Done' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Resting, / })).toBeNull()
  })

  it('Finish clears it', async () => {
    const s = await setup()
    await setMeta(REST_TIMER_KEY, { sessionId: s.id, endsAt: Date.now() + 42_000, durationMs: 90_000 })
    open(s.id)
    await bar()
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Finish session?' })).getByRole('button', { name: 'Finish' }))
    await screen.findByRole('region', { name: 'Session summary' })
    await vi.waitFor(async () => expect(await getMeta(REST_TIMER_KEY)).toBeNull())
  })

  it('Cancel clears it', async () => {
    const s = await setup()
    await setMeta(REST_TIMER_KEY, { sessionId: s.id, endsAt: Date.now() + 42_000, durationMs: 90_000 })
    open(s.id)
    await bar()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Cancel this session?' })).getByRole('button', { name: 'Discard session' }))
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeTruthy()
    await vi.waitFor(async () => expect(await getMeta(REST_TIMER_KEY)).toBeNull())
  })
})
